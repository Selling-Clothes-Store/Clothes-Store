(function () {
  const tokenKey = 'fashionStoreToken';

  function getToken() {
    return sessionStorage.getItem(tokenKey);
  }

  function setToken(token) {
    sessionStorage.setItem(tokenKey, token);
  }

  function clearToken() {
    sessionStorage.removeItem(tokenKey);
  }

  async function request(path, options) {
    const settings = options || {};
    const headers = new Headers(settings.headers || {});
    const token = getToken();

    if (settings.body !== undefined && !(settings.body instanceof FormData)) {
      headers.set('Content-Type', 'application/json');
    }
    if (token) headers.set('Authorization', `Bearer ${token}`);

    let response;
    try {
      response = await fetch(`${window.STORE_API_URL || 'http://localhost:5000/api'}${path}`, {
        ...settings,
        headers
      });
    } catch (error) {
      throw new Error('Cannot reach the API. Check that the backend is running and try again.');
    }

    let payload = {};
    try {
      payload = await response.json();
    } catch (error) {
      if (response.ok) throw new Error('The API returned an unreadable response.');
    }

    if (!response.ok) {
      if (response.status === 401 && path !== '/auth/login') {
        clearToken();
        window.dispatchEvent(new CustomEvent('store:auth-expired'));
      }
      throw new Error(payload.message || `Request failed (${response.status}).`);
    }
    return payload;
  }

  function queryString(values) {
    const query = new URLSearchParams();
    Object.entries(values || {}).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') query.set(key, value);
    });
    const text = query.toString();
    return text ? `?${text}` : '';
  }

  window.StoreAPI = {
    getToken,
    setToken,
    clearToken,
    queryString,
    get: (path) => request(path),
    post: (path, body) => request(path, { method: 'POST', body: JSON.stringify(body) }),
    put: (path, body) => request(path, { method: 'PUT', body: JSON.stringify(body) }),
    delete: (path) => request(path, { method: 'DELETE' })
  };
})();
