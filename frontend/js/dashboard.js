(function () {
  let salesChart;

  function productThumb(image, name) {
    const safeImage = window.StoreApp.escapeHtml(image || '');
    const safeName = window.StoreApp.escapeHtml(name || 'Product');
    return `<span class="product-thumb">${safeImage ? `<img src="${safeImage}" alt="${safeName}" loading="lazy" onerror="this.remove()">` : '<i class="fa-solid fa-shirt"></i>'}</span>`;
  }

  function renderRecentSales(sales) {
    if (!sales.length) {
      return '<div class="empty-state"><i class="fa-regular fa-rectangle-list"></i><strong>No sales yet</strong><span>Completed sales will appear here.</span></div>';
    }
    return `<div class="table-wrap"><table class="data-table dashboard-sales-table">
      <thead><tr><th>Sale</th><th>Customer</th><th>Date</th><th>Total</th></tr></thead>
      <tbody>${sales.map((sale) => `<tr>
        <td class="name-cell">#${window.StoreApp.escapeHtml(sale._id.slice(-6).toUpperCase())}</td>
        <td>${window.StoreApp.escapeHtml(sale.customer ? sale.customer.name : 'Walk-in')}</td>
        <td>${window.StoreApp.formatDate(sale.saleDate)}</td>
        <td class="name-cell">${window.StoreApp.money(sale.total)}</td>
      </tr>`).join('')}</tbody>
    </table></div>`;
  }

  async function render(container) {
    container.innerHTML = '<div class="loading-state"><span class="spinner-border text-primary" role="status"></span><span>Loading your store overview...</span></div>';
    const [statsResult, salesResult, topResult, stockResult] = await Promise.all([
      window.StoreAPI.get('/dashboard/stats'),
      window.StoreAPI.get('/dashboard/recent-sales'),
      window.StoreAPI.get('/dashboard/top-products'),
      window.StoreAPI.get('/inventory?lowStock=true')
    ]);

    const stats = statsResult.data;
    const recentSales = salesResult.data;
    const bestSellers = topResult.data;
    const lowStock = stockResult.data;

    container.innerHTML = `
      <section class="metric-grid" aria-label="Store totals">
        ${metric('fa-sack-dollar', 'purple', 'Total revenue', window.StoreApp.money(stats.totalRevenue), 'All recorded sales')}
        ${metric('fa-box-open', 'blue', 'Total products', stats.totalProducts, 'Products in your catalog')}
        ${metric('fa-users', 'green', 'Total customers', stats.totalCustomers, 'Customer records')}
        ${metric('fa-cart-shopping', 'orange', 'Total orders', stats.totalOrders, 'Completed sales')}
      </section>
      <section class="dashboard-grid">
        <article class="card-panel panel">
          <div class="panel-heading"><div><h2>Sales overview</h2><p>Revenue over the last seven days</p></div><span class="badge-soft badge-ok">7 days</span></div>
          <div class="chart-wrap">${stats.salesOverview.some((day) => day.revenue > 0) ? '<canvas id="sales-chart" aria-label="Sales revenue over the last seven days"></canvas>' : '<div class="chart-empty">No sales recorded in the last seven days.</div>'}</div>
        </article>
        <article class="card-panel panel">
          <div class="panel-heading"><div><h2>Top-selling products</h2><p>Ranked by units sold</p></div><button class="panel-link" type="button" data-nav="products">View products <i class="fa-solid fa-arrow-right ms-1"></i></button></div>
          ${bestSellers.length ? `<div class="product-list">${bestSellers.map((item) => `<div class="product-row">
            ${productThumb('', item.name)}
            <div class="product-row-main"><strong>${window.StoreApp.escapeHtml(item.name)}</strong><small>${window.StoreApp.money(item.revenue)} revenue</small></div>
            <span class="product-row-value">${item.unitsSold} sold</span>
          </div>`).join('')}</div>` : '<div class="empty-state"><i class="fa-solid fa-shirt"></i><strong>No product sales yet</strong><span>Top products will be shown after your first sale.</span></div>'}
        </article>
      </section>
      <section class="dashboard-lower">
        <article class="card-panel panel">
          <div class="panel-heading"><div><h2>Recent sales</h2><p>Your latest recorded transactions</p></div><button class="panel-link" type="button" data-nav="sales">View sales <i class="fa-solid fa-arrow-right ms-1"></i></button></div>
          ${renderRecentSales(recentSales)}
        </article>
        <article class="card-panel panel">
          <div class="panel-heading"><div><h2>Inventory alert</h2><p>Products at or below their low-stock level</p></div><button class="panel-link" type="button" data-nav="inventory">View inventory <i class="fa-solid fa-arrow-right ms-1"></i></button></div>
          ${lowStock.length ? `<div class="product-list">${lowStock.slice(0, 5).map((product) => `<div class="product-row">
            ${productThumb(product.image, product.name)}
            <div class="product-row-main"><strong>${window.StoreApp.escapeHtml(product.name)}</strong><small>${product.stock} in stock</small></div>
            <span class="badge-soft ${product.stock === 0 ? 'badge-low' : 'badge-warn'}">${product.stock === 0 ? 'Out of stock' : 'Low stock'}</span>
          </div>`).join('')}</div>` : '<div class="empty-state"><i class="fa-solid fa-circle-check"></i><strong>Stock looks good</strong><span>No products are currently below their alert level.</span></div>'}
        </article>
      </section>`;

    drawSalesChart(stats.salesOverview);
  }

  function metric(icon, color, label, value, note) {
    return `<article class="card-panel metric-card">
      <span class="metric-icon ${color}"><i class="fa-solid ${icon}"></i></span>
      <div class="metric-copy"><span>${label}</span><strong>${value}</strong></div>
      <small class="metric-foot">${note}</small>
    </article>`;
  }

  function drawSalesChart(days) {
    const canvas = document.getElementById('sales-chart');
    if (!canvas || !window.Chart) return;
    if (salesChart) salesChart.destroy();
    salesChart = new window.Chart(canvas, {
      type: 'line',
      data: {
        labels: days.map((day) => new Date(`${day.date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short' })),
        datasets: [{
          data: days.map((day) => day.revenue),
          borderColor: '#7657ed',
          backgroundColor: (context) => {
            const gradient = context.chart.ctx.createLinearGradient(0, 0, 0, 230);
            gradient.addColorStop(0, 'rgba(118,87,237,.22)');
            gradient.addColorStop(1, 'rgba(118,87,237,0)');
            return gradient;
          },
          borderWidth: 3,
          fill: true,
          tension: .38,
          pointRadius: 3,
          pointHoverRadius: 5,
          pointBackgroundColor: '#fff',
          pointBorderColor: '#7657ed',
          pointBorderWidth: 2
        }]
      },
      options: {
        maintainAspectRatio: false,
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: (context) => ` ${window.StoreApp.money(context.parsed.y)}` } } },
        scales: {
          x: { grid: { display: false }, border: { display: false }, ticks: { color: '#9995ad', font: { size: 11 } } },
          y: { beginAtZero: true, border: { display: false, dash: [4, 4] }, grid: { color: '#f0eef6' }, ticks: { color: '#9995ad', font: { size: 10 }, callback: (value) => window.StoreApp.money(value) } }
        }
      }
    });
  }

  window.StoreDashboard = { render };
})();
