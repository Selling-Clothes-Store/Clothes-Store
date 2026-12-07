(function () {
  let reportChart;

  async function render(container, period) {
    const selectedPeriod = period || 'daily';
    container.innerHTML = window.StoreApp.loading('Loading report...');
    const result = await window.StoreAPI.get(`/reports/${selectedPeriod}`);
    const report = result.data;
    const tabs = `<div class="toolbar">${['daily', 'weekly', 'monthly', 'inventory'].map((value) => `<button class="btn ${selectedPeriod === value ? 'btn-primary' : 'btn-light'}" data-action="report-period" data-period="${value}">${capitalize(value)}</button>`).join('')}</div>`;

    if (selectedPeriod === 'inventory') {
      container.innerHTML = `${tabs}<section class="summary-strip"><article class="card-panel summary-tile"><span>Products tracked</span><strong>${report.totalProducts}</strong></article><article class="card-panel summary-tile"><span>Total units</span><strong>${report.totalUnits}</strong></article><article class="card-panel summary-tile"><span>Low-stock products</span><strong>${report.lowStockProducts.length}</strong></article></section>
        <section class="card-panel panel"><div class="panel-heading"><div><h2>Inventory report</h2><p>Current stock levels from the database</p></div></div>
        ${report.products.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>Product</th><th>Category</th><th>Stock</th><th>Alert at</th><th>Status</th></tr></thead><tbody>${report.products.map((product) => {
          const low = product.stock <= product.lowStockThreshold;
          return `<tr><td class="name-cell">${window.StoreApp.escapeHtml(product.name)}</td><td>${window.StoreApp.escapeHtml(product.category ? product.category.name : 'Uncategorized')}</td><td>${product.stock}</td><td>${product.lowStockThreshold}</td><td><span class="badge-soft ${low ? 'badge-low' : 'badge-ok'}">${low ? 'Low stock' : 'In stock'}</span></td></tr>`;
        }).join('')}</tbody></table></div>` : window.StoreApp.emptyState('fa-boxes-stacked', 'No products to report', 'Add products to see inventory levels.')}</section>`;
      return;
    }

    container.innerHTML = `${tabs}
      <section class="summary-strip"><article class="card-panel summary-tile"><span>Revenue</span><strong>${window.StoreApp.money(report.totalRevenue)}</strong></article><article class="card-panel summary-tile"><span>Sales</span><strong>${report.totalSales}</strong></article><article class="card-panel summary-tile"><span>Discounts</span><strong>${window.StoreApp.money(report.totalDiscount)}</strong></article></section>
      <section class="dashboard-grid">
        <article class="card-panel panel"><div class="panel-heading"><div><h2>${capitalize(selectedPeriod)} sales</h2><p>${window.StoreApp.formatDate(report.from)} – ${window.StoreApp.formatDate(report.to)}</p></div></div><div class="chart-wrap">${report.salesByDay.length ? '<canvas id="report-chart" aria-label="Sales by day"></canvas>' : '<div class="chart-empty">No sales recorded in this period.</div>'}</div></article>
        <article class="card-panel panel"><div class="panel-heading"><div><h2>Best sellers</h2><p>Products ranked by units sold</p></div></div>
          ${report.bestSellingProducts.length ? `<div class="product-list">${report.bestSellingProducts.map((item) => `<div class="product-row"><span class="product-thumb"><i class="fa-solid fa-shirt"></i></span><div class="product-row-main"><strong>${window.StoreApp.escapeHtml(item.name)}</strong><small>${window.StoreApp.money(item.revenue)}</small></div><span class="product-row-value">${item.unitsSold} sold</span></div>`).join('')}</div>` : window.StoreApp.emptyState('fa-chart-line', 'No sales in this period', 'The report will update when sales are recorded.')}</article>
      </section>`;
    drawChart(report.salesByDay);
  }

  function drawChart(days) {
    const canvas = document.getElementById('report-chart');
    if (!canvas || !window.Chart) return;
    if (reportChart) reportChart.destroy();
    reportChart = new window.Chart(canvas, {
      type: 'bar',
      data: {
        labels: days.map((day) => new Date(`${day._id}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })),
        datasets: [{ label: 'Revenue', data: days.map((day) => day.revenue), backgroundColor: '#8a6bf2', borderRadius: 6, maxBarThickness: 34 }]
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

  function capitalize(value) {
    return value.charAt(0).toUpperCase() + value.slice(1);
  }

  window.StoreReports = { render };
})();
