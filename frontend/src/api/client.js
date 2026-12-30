const baseUrl = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000';

async function request(path, options = {}) {
  let response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      ...options,
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers,
      },
    });
  } catch {
    throw new Error('Can’t reach the local API. Start the backend and check port 8000.');
  }

  const body = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(typeof body?.detail === 'string' ? body.detail : `Request failed (${response.status})`);
  }
  return body;
}

const post = (body = {}) => ({ method: 'POST', body: JSON.stringify(body) });
const agentPath = (id) => `/api/v1/agents/${encodeURIComponent(id)}`;

export const agentApi = {
  list: (options = {}) => request('/api/v1/agents/', options),
  get: (id, options = {}) => request(agentPath(id), options),
  providers: (options = {}) => request('/api/v1/agents/providers/available', options),
  elevenLabsVoices: (options = {}) => request('/api/v1/agents/providers/elevenlabs/voices', options),
  templates: (options = {}) => request('/api/v1/agents/config/template', options),
  create: (config) => request('/api/v1/agents/', post(config)),
  update: (id, data) => request(agentPath(id), { method: 'PUT', body: JSON.stringify(data) }),
  remove: (id) => request(agentPath(id), { method: 'DELETE' }),
  start: (id) => request(`${agentPath(id)}/start`, post()),
  stop: (id) => request(`${agentPath(id)}/stop`, post()),
  call: (id, toNumber) => request(`${agentPath(id)}/call`, post({ to_number: toNumber })),
};

export const conversationApi = {
  list: ({ offset = 0, limit = 10, agentId = '', search = '', sort = 'newest', signal } = {}) => {
    const params = new URLSearchParams({ offset, limit, sort });
    if (agentId) params.set('agent_id', agentId);
    if (search) params.set('search', search);
    return request(`/api/v1/conversations?${params}`, { signal });
  },
  overview: (days, signal) => request(`/api/v1/conversations/overview?days=${days}`, { signal }),
  topAgents: (days, signal) => request(`/api/v1/conversations/top-agents?days=${days}`, { signal }),
  activity: (days, signal) => request(`/api/v1/conversations/activity?days=${days}`, { signal }),
  agents: (signal) => request('/api/v1/conversations/agents', { signal }),
  get: (id, signal) => request(`/api/v1/conversations/${encodeURIComponent(id)}`, { signal }),
};
