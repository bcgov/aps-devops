#!/usr/bin/env python3
"""Offline coexistence checks: python3 sdx/chart/sdx-edge/ci/instances.py."""
from pathlib import Path
import base64
import subprocess
import tempfile
import yaml

CHART = Path(__file__).resolve().parents[1]


def render(edge, suffix='', chart=CHART, overrides=None):
    values = {
        'environment': suffix or 'apsdev',
        'instanceSuffix': suffix,
        'edgeId': edge if suffix else '',
        'bootstrap': {'tls': {'token': 'test-only-token'}},
        'route': {'host': f'{edge}.{suffix}.apsdev.servers.sdx' if suffix else f'{edge}.apsdev.servers.sdx'},
    }
    if suffix:
        values['publicHttpIngress'] = edge == 'pzgw'
    if edge == 'pzgw':
        values['shared'] = {'rbac': False, 'ca_secret': False,
                            'fluentbit': {'enabled': False}, 'prometheus': {'enabled': False}}
    values.update(overrides or {})
    with tempfile.NamedTemporaryFile(mode='w', suffix='.yaml') as f:
        yaml.safe_dump(values, f)
        f.flush()
        result = subprocess.check_output(['helm', 'template', edge + ('-' + suffix if suffix else ''), str(chart), '-f', f.name], text=True)
    return [d for d in yaml.safe_load_all(result) if d]


def key(resource):
    return resource['kind'], resource['metadata']['name']


def podspec(resource):
    if resource['kind'] in ['Deployment', 'StatefulSet', 'Job']:
        return resource['spec']['template']['spec']
    if resource['kind'] == 'CronJob':
        return resource['spec']['jobTemplate']['spec']['template']['spec']


def check():
    all_resources = {}
    workloads = []
    for suffix in ['', 'bct', 'bc']:
        docs = render('share0', suffix) + render('pzgw', suffix)
        resources = {key(d): d for d in docs}
        assert len(resources) == len(docs), 'duplicate resource within instance'
        assert not (resources.keys() & all_resources.keys()), 'instances collide'
        all_resources.update(resources)
        shared_suffix = '-' + suffix if suffix else ''
        for d in docs:
            pod = podspec(d)
            if pod:
                if 'serviceAccountName' in pod:
                    assert ('ServiceAccount', pod['serviceAccountName']) in resources
                for volume in pod.get('volumes', []):
                    if 'configMap' in volume:
                        assert ('ConfigMap', volume['configMap']['name']) in resources
                    if 'secret' in volume:
                        secret = volume['secret']['secretName']
                        # Client/server and edge root secrets are created by bootstrap.
                        assert ('Secret', secret) in resources or secret == 'sdx-edge-ca' + shared_suffix or any(
                            secret == f'sdx-edge-{edge}{shared_suffix}-{kind}'
                            for edge in ['pzgw', 'share0'] for kind in ['client', 'server'])
            if d['kind'] == 'RoleBinding':
                assert (d['roleRef']['kind'], d['roleRef']['name']) in resources
                assert all(('ServiceAccount', s['name']) in resources for s in d['subjects'])
            if d['kind'] == 'Route':
                assert ('Service', d['spec']['to']['name']) in resources
            if d['kind'] in ['Deployment', 'StatefulSet']:
                workloads.append((suffix, d['spec']['template']['metadata']['labels']))
        for edge in ['pzgw', 'share0']:
            deployment = resources['Deployment', f'sdx-edge-{edge}{shared_suffix}']
            env = {e['name']: e.get('value') for e in podspec(deployment)['containers'][0]['env']}
            assert env['SDX_EDGE_ID'] == edge
            assert f'runtime-group:sdx-edge-{edge},' in env['KONG_CLUSTER_DP_LABELS']
            assert deployment['spec']['template']['metadata']['labels']['app.kubernetes.io/name'] == 'sdx-edge' + shared_suffix
            policy = resources['NetworkPolicy', f'sdx-ingress-sdx-edge-{edge}{shared_suffix}']
            ingress = policy['spec']['ingress']
            assert ingress[0]['from'] == [{'namespaceSelector': {'matchLabels': {'network.openshift.io/policy-group': 'ingress'}}}]
            assert {p['port'] for p in ingress[0]['ports']} == ({8443, 8000} if suffix and edge == 'pzgw' else {8443})
            assert policy['spec']['podSelector']['matchLabels'] == deployment['spec']['selector']['matchLabels']
            if suffix:
                base = f'sdx-edge-{edge}{shared_suffix}'
                for job in ['bootstrap', 'renewal']:
                    role = resources['Role', f'{base}-cert-{job}']
                    for rule in role['rules']:
                        assert 'delete' not in rule['verbs']
                        if rule['verbs'] == ['create']:
                            assert job == 'bootstrap' and rule['resources'] == ['secrets']
                            continue  # Kubernetes cannot restrict create by name.
                        assert rule['resourceNames'], 'Existing resources must be name-scoped'
                        allowed = {base + '-client', base + '-server'} if rule['resources'] == ['secrets'] else {base}
                        if job == 'bootstrap':
                            allowed.add(base + '-client-next')
                            if edge == 'share0': allowed.add('sdx-edge-ca' + shared_suffix)
                        elif edge == 'share0':
                            allowed.add('sdx-fluentbit' + shared_suffix)
                        assert set(rule['resourceNames']) <= allowed, 'Certificate job can modify another edge'
                renewal_job = resources['CronJob', base + '-cert-renewal']
                assert podspec(renewal_job)['serviceAccountName'] == base + '-cert-renewal'
                assert 'kubectl delete' not in podspec(renewal_job)['containers'][0]['command'][-1]
                assert all('create' not in rule['verbs'] for rule in resources['Role', base + '-cert-renewal']['rules'])
        renewal = resources['CronJob', f'sdx-edge-share0{shared_suffix}-cert-renewal']
        script = podspec(renewal)['containers'][0]['command'][-1]
        assert f'rollout restart deployment sdx-fluentbit{shared_suffix}\n' in script + '\n'
        bootstrap = next(d for d in docs if d['kind'] == 'Job' and d['metadata']['name'].startswith('sdx-edge-share0'))
        assert f'generic sdx-edge-ca{shared_suffix} ' in podspec(bootstrap)['containers'][0]['command'][-1]
        for d in docs:
            if d['kind'] == 'Service':
                selector = d['spec'].get('selector', {})
                matches = [s for s, labels in workloads if selector and all(labels.get(k) == v for k, v in selector.items())]
                assert matches and all(s == suffix for s in matches), f'service selector crosses instance: {key(d)}'
    # Check every selector against the complete set, including future instances.
    for d in all_resources.values():
        if d['kind'] in ['Service', 'Deployment', 'StatefulSet']:
            selector = d['spec'].get('selector', {})
            selector = selector.get('matchLabels', selector)
            matches = {s for s, labels in workloads if selector and all(labels.get(k) == v for k, v in selector.items())}
            assert len(matches) == 1, f'selector crosses instances: {key(d)}'
    original_ca = next(d for d in render('share0') if key(d) == ('Secret', 'sdx-public-ca'))['data']['ca.crt']
    additional_ca = next(d for d in render('share0', 'bct', overrides={'tls': {'additional_ca': 'TEST-UPSTREAM-ROOT'}}) if key(d) == ('Secret', 'sdx-public-ca-bct'))['data']['ca.crt']
    assert base64.b64decode(additional_ca).decode() == base64.b64decode(original_ca).decode().strip() + '\nTEST-UPSTREAM-ROOT'
    bad = subprocess.run(['helm', 'template', 'invalid', str(CHART), '--set', 'instanceSuffix=bad-suffix'], capture_output=True)
    assert bad.returncode != 0 and b'instanceSuffix must' in bad.stderr
    print(f'PASS: {len(all_resources)} resources coexist across legacy, bct and bc; identities and references isolated')


if __name__ == '__main__':
    check()
