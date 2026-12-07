(function () {
  let products = [];

  async function render(container) {
    container.innerHTML = window.StoreApp.loading('Loading sales history...');
    const result = await window.StoreAPI.get('/sales');
    const sales = result.data;
    container.innerHTML = `<section class="card-panel panel">
      ${sales.length ? `<div class="table-wrap"><table class="data-table">
        <thead><tr><th>Sale</th><th>Date</th><th>Customer</th><th>Items</th><th>Discount</th><th>Total</th><th class="text-end">Details</th></tr></thead>
        <tbody>${sales.map((sale) => `<tr>
          <td class="name-cell">#${window.StoreApp.escapeHtml(sale._id.slice(-6).toUpperCase())}</td>
          <td>${window.StoreApp.formatDate(sale.saleDate)}</td>
          <td>${window.StoreApp.escapeHtml(sale.customer ? sale.customer.name : 'Walk-in')}</td>
          <td>${sale.items.reduce((sum, item) => sum + item.quantity, 0)}</td>
          <td>${window.StoreApp.money(sale.discount)}</td>
          <td class="name-cell">${window.StoreApp.money(sale.total)}</td>
          <td><div class="row-actions"><button class="icon-button" data-action="sale-view" data-id="${sale._id}" aria-label="View sale"><i class="fa-regular fa-eye"></i></button></div></td>
        </tr>`).join('')}</tbody></table></div>` : window.StoreApp.emptyState('fa-receipt', 'No sales recorded', 'Create a sale to see it in your sales history.')}</section>`;
  }

  async function openForm() {
    try {
      const [productsResult, customersResult] = await Promise.all([
        window.StoreAPI.get('/products'),
        window.StoreAPI.get('/customers')
      ]);
      products = productsResult.data;
      const customers = customersResult.data;

      window.StoreApp.modal('Create a sale', `
        <form data-form="sale">
          <div class="mb-3"><label class="form-label">Customer</label><select class="form-select" name="customer"><option value="">Walk-in customer</option>${customers.map((customer) => `<option value="${customer._id}">${window.StoreApp.escapeHtml(customer.name)} · ${window.StoreApp.escapeHtml(customer.phone)}</option>`).join('')}</select></div>
          <div class="d-flex align-items-center justify-content-between mb-2"><label class="form-label mb-0">Products *</label><button class="btn btn-sm btn-outline-primary" type="button" data-action="sale-add-row"><i class="fa-solid fa-plus me-1"></i>Add item</button></div>
          <div id="sale-items">${productRow()}</div>
          <div class="row g-2 mt-1"><div class="col-md-6"><label class="form-label">Discount amount</label><input class="form-control" type="number" name="discount" min="0" step="0.01" value="0"></div><div class="col-md-6"><div class="form-hint pt-4">Discount is a fixed amount, not a percentage.</div></div></div>
          <div class="sale-total-box"><div class="sale-total-line"><span>Subtotal estimate</span><strong id="sale-subtotal">${window.StoreApp.money(0)}</strong></div><div class="sale-total-line"><span>Discount</span><strong id="sale-discount">${window.StoreApp.money(0)}</strong></div><div class="sale-total-line total"><span>Estimated total</span><strong id="sale-total">${window.StoreApp.money(0)}</strong></div><div id="sale-stock-note" class="form-hint"></div></div>
          <div class="modal-actions"><button class="btn btn-light" type="button" data-bs-dismiss="modal">Cancel</button><button class="btn btn-primary" type="submit">Save sale</button></div>
        </form>`);
      syncRow(document.querySelector('#sale-items .sale-item-row'));
      updateEstimate(document.querySelector('form[data-form="sale"]'));
    } catch (error) {
      window.StoreApp.toast(error.message, true);
    }
  }

  function productRow() {
    const available = products.filter((product) => product.stock > 0);
    return `<div class="sale-item-row">
      <div class="sale-product-select"><label class="form-label">Product</label><select class="form-select sale-product"><option value="">Choose a product</option>${available.map((product) => `<option value="${product._id}">${window.StoreApp.escapeHtml(product.name)} · ${window.StoreApp.money(product.price)} · ${product.stock} left</option>`).join('')}</select></div>
      <div><label class="form-label">Size</label><select class="form-select sale-size"><option value="">Size</option></select></div>
      <div><label class="form-label">Qty</label><input class="form-control sale-quantity" type="number" min="1" step="1" value="1"></div>
      <div><label class="form-label">Line</label><span class="sale-line-price form-control bg-white">${window.StoreApp.money(0)}</span></div>
      <button class="icon-button text-danger mb-0" type="button" data-action="sale-remove-row" aria-label="Remove item"><i class="fa-regular fa-trash-can"></i></button>
    </div>`;
  }

  function addItemRow(form) {
    document.getElementById('sale-items').insertAdjacentHTML('beforeend', productRow());
    syncRow(document.querySelector('#sale-items .sale-item-row:last-child'));
    updateEstimate(form);
  }

  function syncRow(row) {
    if (!row) return;
    const product = products.find((item) => item._id === row.querySelector('.sale-product').value);
    const size = row.querySelector('.sale-size');
    size.innerHTML = `<option value="">Size</option>${product ? product.sizes.map((value) => `<option value="${value}">${value}</option>`).join('') : ''}`;
  }

  function updateEstimate(form) {
    if (!form) return;
    let subtotal = 0;
    let hasStockIssue = false;
    form.querySelectorAll('.sale-item-row').forEach((row) => {
      const product = products.find((item) => item._id === row.querySelector('.sale-product').value);
      const quantity = Number(row.querySelector('.sale-quantity').value) || 0;
      const lineTotal = product ? product.price * quantity : 0;
      subtotal += lineTotal;
      row.querySelector('.sale-line-price').textContent = window.StoreApp.money(lineTotal);
      if (product && quantity > product.stock) hasStockIssue = true;
    });
    const discount = Number(form.querySelector('[name="discount"]').value) || 0;
    document.getElementById('sale-subtotal').textContent = window.StoreApp.money(subtotal);
    document.getElementById('sale-discount').textContent = window.StoreApp.money(discount);
    document.getElementById('sale-total').textContent = window.StoreApp.money(Math.max(0, subtotal - discount));
    document.getElementById('sale-stock-note').textContent = hasStockIssue ? 'One or more quantities exceed available stock. The API will reject the sale unless stock is sufficient.' : '';
  }

  async function save(form) {
    const items = [...form.querySelectorAll('.sale-item-row')].map((row) => ({
      product: row.querySelector('.sale-product').value,
      size: row.querySelector('.sale-size').value,
      quantity: Number(row.querySelector('.sale-quantity').value)
    })).filter((item) => item.product);

    if (!items.length) throw new Error('Add at least one product to the sale.');
    if (items.some((item) => !item.size || !Number.isInteger(item.quantity) || item.quantity < 1)) {
      throw new Error('Choose a size and a whole-number quantity for each item.');
    }
    const customer = new FormData(form).get('customer');
    const discount = Number(new FormData(form).get('discount')) || 0;
    const result = await window.StoreAPI.post('/sales', { customer: customer || null, items, discount });
    window.StoreApp.closeModal();
    window.StoreApp.toast(`Sale saved. Total: ${window.StoreApp.money(result.data.total)}`);
    await window.StoreApp.refresh();
  }

  async function view(id) {
    const result = await window.StoreAPI.get(`/sales/${id}`);
    const sale = result.data;
    window.StoreApp.modal(`Sale #${sale._id.slice(-6).toUpperCase()}`, `
      <div class="d-flex flex-wrap justify-content-between gap-2 mb-3">
        <span class="muted">${window.StoreApp.formatDate(sale.saleDate)}</span>
        <span class="badge-soft badge-ok">${window.StoreApp.escapeHtml(sale.customer ? sale.customer.name : 'Walk-in customer')}</span>
      </div>
      <div class="table-wrap"><table class="data-table"><thead><tr><th>Product</th><th>Size</th><th>Qty</th><th>Price</th><th>Line total</th></tr></thead>
        <tbody>${sale.items.map((item) => `<tr><td class="name-cell">${window.StoreApp.escapeHtml(item.productName)}</td><td>${window.StoreApp.escapeHtml(item.size)}</td><td>${item.quantity}</td><td>${window.StoreApp.money(item.unitPrice)}</td><td>${window.StoreApp.money(item.lineTotal)}</td></tr>`).join('')}</tbody>
      </table></div>
      <div class="sale-total-box mt-3"><div class="sale-total-line"><span>Subtotal</span><strong>${window.StoreApp.money(sale.subtotal)}</strong></div><div class="sale-total-line"><span>Discount</span><strong>${window.StoreApp.money(sale.discount)}</strong></div><div class="sale-total-line total"><span>Total</span><strong>${window.StoreApp.money(sale.total)}</strong></div></div>
      <div class="modal-actions"><button class="btn btn-light" type="button" data-bs-dismiss="modal">Close</button></div>`);
  }

  window.StoreSales = { render, openForm, addItemRow, syncRow, updateEstimate, save, view };
})();
