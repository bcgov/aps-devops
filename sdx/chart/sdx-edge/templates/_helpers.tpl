{{/* vim: set filetype=mustache: */}}
{{/*
Define the fullname of the service
*/}}
{{- define "sdx-edge.fullname" -}}
{{- printf "%s-%s" "sdx-edge" .Release.Name | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/*
Create chart name and version as used by the chart label.
*/}}
{{- define "sdx-edge.chart" -}}
{{- printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/*
Common labels
*/}}
{{- define "sdx-edge.labels" -}}
helm.sh/chart: {{ include "sdx-edge.chart" . }}
{{- if .Chart.AppVersion }}
app.kubernetes.io/version: {{ .Chart.AppVersion | trunc 63 | trimSuffix "-" | trimSuffix "." | quote }}
{{- end }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
{{- end }}
{{/* Release packages use the same immutable image for init and proxy. */}}
{{- define "sdx-edge.image" -}}
{{- if .Values.kong.imageDigest -}}
ghcr.io/bcgov/aps-devops/sdx-access-point@{{ .Values.kong.imageDigest }}
{{- else -}}
ghcr.io/bcgov/aps-devops/sdx-access-point:{{ default .Chart.AppVersion .Values.kong.imageTag }}
{{- end -}}
{{- end -}}

{{/* Shared resources belong to one P2P instance, shared by its edges. */}}
{{- define "sdx-edge.sharedName" -}}
{{- $suffix := default "" .root.Values.instanceSuffix -}}
{{- if and $suffix (not (regexMatch "^[a-z0-9]{1,12}$" $suffix)) -}}
{{- fail "instanceSuffix must be empty or 1-12 lowercase alphanumeric characters" -}}
{{- end -}}
{{- printf "%s%s" .name (ternary (printf "-%s" $suffix) "" (ne $suffix "")) -}}
{{- end -}}

{{- define "sdx-edge.edgeId" -}}
{{- default .Release.Name .Values.edgeId -}}
{{- end -}}

{{/* GWA targets the logical runtime group, not the suffixed release. */}}
{{- define "sdx-edge.runtimeGroup" -}}
{{- if .Values.edgeId -}}
{{- printf "sdx-edge-%s" .Values.edgeId -}}
{{- else -}}
{{- include "sdx-edge.fullname" . -}}
{{- end -}}
{{- end -}}

{{/* Keep the default bundle byte-for-byte; append configured upstream roots. */}}
{{- define "sdx-edge.publicCa" -}}
{{- if .Values.tls.additional_ca -}}
{{- printf "%s\n%s" (trim .Values.tls.public_ca) (trim .Values.tls.additional_ca) -}}
{{- else -}}
{{- .Values.tls.public_ca -}}
{{- end -}}
{{- end -}}

{{/* New instances use per-edge certificate service accounts and permissions. */}}
{{- define "sdx-edge.certificateJobName" -}}
{{- if .root.Values.instanceSuffix -}}
{{- printf "%s-cert-%s" (include "sdx-edge.fullname" .root) .job -}}
{{- else -}}
{{- printf "sdx-job-cert-%s" .job -}}
{{- end -}}
{{- end -}}
