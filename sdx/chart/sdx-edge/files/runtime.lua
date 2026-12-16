-- Attach only to the p2p.runtime branch, after copying any operator record.
local function object(value)
    return type(value) == "table" and value or {}
end

local function host_from_url(url)
    if type(url) ~= "string" then return nil end
    local authority = url:match("^https?://([^/?#%s]+)")
    if not authority then return nil end
    authority = authority:gsub("^.*@", "")
    return authority:match("^(%[[^%]]+%])") or authority:match("^([^:]+)")
end

function runtime(tag, timestamp, record)
    local tags = {}
    for _, item in ipairs(object(object(record.service).tags)) do
        if type(item) == "string" then
            local key, value = item:match("^([^:]+):(.*)$")
            if key then tags[key] = value end
        end
    end

    local host = record.request_uri_host
    if type(host) ~= "string" or host == "" then
        host = host_from_url(object(record.request).url) or "no.host"
    end
    local out = { request_uri_host = host }
    if next(tags) then out.service = { tags = tags } end
    local name = object(record.route).name
    if type(name) == "string" then out.route = { name = name } end
    local username = object(record.consumer).username
    if type(username) == "string" then out.consumer = { username = username } end
    local status = object(record.response).status
    if type(status) == "number" then out.response = { status = status } end
    return 2, timestamp, out
end
