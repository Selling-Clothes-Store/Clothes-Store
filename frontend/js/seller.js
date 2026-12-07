(function () {
  async function render(container) {
    container.innerHTML = window.StoreApp.loading('Loading seller dashboard...');
    const [statsResult, dailyResult, salesResult, topResult, stockResult] = await Promise.all([
      window.StoreAPI.get('/dashboard/stats'),
      window.StoreAPI.get('/reports/daily'),
      window.StoreAPI.get('/dashboard/recent-sales'),
      window.StoreAPI.get('/dashboard/top-products'),
      window.StoreAPI.get('/inventory?lowStock=true')
    ]);

    const stats = statsResult.data;
    const daily = dailyResult.data;
    const sales = salesResult.data;
    const products = topResult.data;
    const lowStock = stockResult.data;

    container.innerHTML = `
      <section class="metric-grid" aria-label="Seller totals">
        ${metric('fa-cart-shopping', 'purple', "Today's revenue", window.StoreApp.money(daily.totalRevenue), `${daily.totalSales} sale${daily.totalSales === 1 ? '' : 's'} today`)}
        ${metric('fa-box-open', 'blue', 'Products', stats.totalProducts, 'Active catalog items')}
        ${metric('fa-users', 'green', 'Customers', stats.totalCustomers, 'Customer records')}
        ${metric('fa-chart-line', 'orange', 'All-time revenue', window.StoreApp.money(stats.totalRevenue), 'All recorded sales')}
      </section>
      <section class="dashboard-grid">
        <article class="card-panel panel">
          <div class="panel-heading"><div><h2>Sales overview</h2><p>Revenue over the last seven days</p></div><span class="badge-soft badge-ok">This week</span></div>
          <div class="chart-wrap">${stats.salesOverview.some((day) => day.revenue > 0) ? '<canvas id="sales-chart" aria-label="Sales revenue over the last seven days"></canvas>' : '<div class="chart-empty">No sales recorded in the last seven days.</div>'}</div>
        </article>
        <article class="card-panel panel">
          <div class="panel-heading"><div><h2>Top-selling products</h2><p>Ranked by units sold</p></div><button class="panel-link" type="button" data-nav="products">Manage products <i class="fa-solid fa-arrow-right ms-1"></i></button></div>
          ${products.length ? `<div class="product-list">${products.map((item) => `<div class="product-row"><span class="product-thumb"><i class="fa-solid fa-shirt"></i></span><div class="product-row-main"><strong>${window.StoreApp.escapeHtml(item.name)}</strong><small>${window.StoreApp.money(item.revenue)} revenue</small></div><span class="product-row-value">${item.unitsSold} sold</span></div>`).join('')}</div>` : window.StoreApp.emptyState('fa-shirt', 'No product sales yet', 'Products appear here after sales are recorded.')}
        </article>
      </section>
      <section class="dashboard-lower">
        <article class="card-panel panel">
          <div class="panel-heading"><div><h2>Recent sales</h2><p>Latest transactions from your store</p></div><button class="panel-link" type="button" data-nav="sales">View sales <i class="fa-solid fa-arrow-right ms-1"></i></button></div>
          ${sales.length ? `<div class="table-wrap"><table class="data-table dashboard-sales-table"><thead><tr><th>Sale</th><th>Customer</th><th>Date</th><th>Total</th></tr></thead><tbody>${sales.map((sale) => `<tr><td class="name-cell">#${window.StoreApp.escapeHtml(sale._id.slice(-6).toUpperCase())}</td><td>${window.StoreApp.escapeHtml(sale.customer ? sale.customer.name : 'Walk-in')}</td><td>${window.StoreApp.formatDate(sale.saleDate)}</td><td class="name-cell">${window.StoreApp.money(sale.total)}</td></tr>`).join('')}</tbody></table></div>` : window.StoreApp.emptyState('fa-receipt', 'No sales yet', 'New sales will appear here.')}
        </article>
        <article class="card-panel panel">
          <div class="panel-heading"><div><h2>Inventory alert</h2><p>Products that need attention</p></div><button class="panel-link" type="button" data-nav="inventory">View inventory <i class="fa-solid fa-arrow-right ms-1"></i></button></div>
          ${lowStock.length ? `<div class="product-list">${lowStock.slice(0, 5).map((product) => `<div class="product-row"><span class="product-thumb">${product.image ? `<img src="${window.StoreApp.escapeHtml(product.image)}" alt="" onerror="this.remove()">` : '<i class="fa-solid fa-shirt"></i>'}</span><div class="product-row-main"><strong>${window.StoreApp.escapeHtml(product.name)}</strong><small>${product.stock} in stock</small></div><span class="badge-soft ${product.stock === 0 ? 'badge-low' : 'badge-warn'}">${product.stock === 0 ? 'Out of stock' : 'Low stock'}</span></div>`).join('')}</div>` : window.StoreApp.emptyState('fa-circle-check', 'Stock looks good', 'No products are below their stock alert.')}
        </article>
      </section>`;

    drawChart(stats.salesOverview);
  }

  function metric(icon, color, label, value, note) {
    return `<article class="card-panel metric-card"><span class="metric-icon ${color}"><i class="fa-solid ${icon}"></i></span><div class="metric-copy"><span>${label}</span><strong>${value}</strong></div><small class="metric-foot">${note}</small></article>`;
  }

  function drawChart(days) {
    const canvas = document.getElementById('sales-chart');
    if (!canvas || !window.Chart) return;
    if (window.storeSellerChart) window.storeSellerChart.destroy();
    window.storeSellerChart = new window.Chart(canvas, {
      type: 'line',
      data: {
        labels: days.map((day) => new Date(`${day.date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short' })),
        datasets: [{
          data: days.map((day) => day.revenue),
          borderColor: '#7657ed',
          backgroundColor: 'rgba(118,87,237,.12)',
          borderWidth: 3,
          fill: true,
          tension: .38,
          pointRadius: 3
        }]
      },
      options: {
        maintainAspectRatio: false,
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: (context) => ` ${window.StoreApp.money(context.parsed.y)}` } } },
        scales: {
          x: { grid: { display: false }, border: { display: false }, ticks: { color: '#9995ad' } },
          y: { beginAtZero: true, border: { display: false }, grid: { color: '#f0eef6' }, ticks: { color: '#9995ad', callback: (value) => window.StoreApp.money(value) } }
        }
      }
    });
  }

  window.StoreSellerDashboard = { render };
})();
