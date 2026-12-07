(function () {
  async function login(email, password) {
    const result = await window.StoreAPI.post('/auth/login', { email, password });
    window.StoreAPI.setToken(result.data.token);

    try {
      const current = await window.StoreAPI.get('/auth/me');
      return current.data;
    } catch (error) {
      window.StoreAPI.clearToken();
      throw error;
    }
  }

  async function registerCustomer(details) {
    const result = await window.StoreAPI.post('/auth/customer/register', details);
    window.StoreAPI.setToken(result.data.token);
    return result.data.user;
  }

  async function currentUser() {
    if (!window.StoreAPI.getToken()) return null;
    try {
      const result = await window.StoreAPI.get('/auth/me');
      return result.data;
    } catch (error) {
      window.StoreAPI.clearToken();
      if (error.message.includes('Cannot reach the API')) throw error;
      return null;
    }
  }

  function logout() {
    window.StoreAPI.clearToken();
    window.dispatchEvent(new CustomEvent('store:logout'));
  }

  window.StoreAuth = { login, registerCustomer, currentUser, logout };
})();
