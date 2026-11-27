/* Expense & Budget Visualizer
 * Vanilla JavaScript, data saved in the browser (localStorage). */
(function () {
  'use strict';

  /* ---------- Constants ---------- */
  var KEYS = {
    transactions: 'ebv.transactions',
    categories: 'ebv.customCategories',
    sort: 'ebv.sort',
    theme: 'ebv.theme'
  };

  var DEFAULT_CATEGORIES = ['Food', 'Transport', 'Fun'];
  var BASE_COLORS = { Food: '#F28C38', Transport: '#2F7DE1', Fun: '#9B5DE5' };
  var EXTRA_COLORS = ['#10B981', '#EF476F', '#06B6D4', '#E9C46A', '#8D6E63', '#D6336C', '#5C7CFA', '#6C757D'];

  /* ---------- Storage helpers ---------- */
  function load(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }

  function save(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
      /* Storage unavailable (private mode / full): app keeps working in memory. */
    }
  }

  /* ---------- State ---------- */
  var storedTx = load(KEYS.transactions, []);
  var storedCats = load(KEYS.categories, []);

  var state = {
    transactions: Array.isArray(storedTx) ? storedTx.filter(isValidTransaction) : [],
    customCategories: Array.isArray(storedCats)
      ? storedCats.filter(function (c) { return typeof c === 'string' && c.trim(); })
      : [],
    sort: load(KEYS.sort, 'newest'),
    theme: load(KEYS.theme, null)
  };

  var chart = null;

  function isValidTransaction(t) {
    return t && typeof t.name === 'string' && typeof t.category === 'string' &&
      typeof t.amount === 'number' && isFinite(t.amount);
  }

  /* ---------- DOM ---------- */
  var $ = function (id) { return document.getElementById(id); };

  var els = {
    form: $('transaction-form'),
    name: $('item-name'),
    amount: $('item-amount'),
    category: $('item-category'),
    formError: $('form-error'),
    catForm: $('category-form'),
    newCategory: $('new-category'),
    catError: $('category-error'),
    sort: $('sort-select'),
    list: $('transaction-list'),
    listEmpty: $('list-empty'),
    total: $('total-balance'),
    chartWrap: $('chart-wrap'),
    canvas: $('spending-chart'),
    chartEmpty: $('chart-empty'),
    legend: $('chart-legend'),
    themeToggle: $('theme-toggle')
  };

  /* ---------- Formatting ---------- */
  var money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

  function formatMoney(value) {
    return money.format(value);
  }

  /* ---------- Categories ---------- */
  function allCategories() {
    return DEFAULT_CATEGORIES.concat(state.customCategories);
  }

  function colorFor(category) {
    if (BASE_COLORS[category]) return BASE_COLORS[category];
    var index = state.customCategories.indexOf(category);
    if (index < 0) return EXTRA_COLORS[EXTRA_COLORS.length - 1];
    return EXTRA_COLORS[index % EXTRA_COLORS.length];
  }

  function renderCategoryOptions() {
    var previous = els.category.value;
    els.category.innerHTML = '';

    var placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = 'Select category';
    els.category.appendChild(placeholder);

    allCategories().forEach(function (name) {
      var option = document.createElement('option');
      option.value = name;
      option.textContent = name;
      els.category.appendChild(option);
    });

    if (previous && allCategories().indexOf(previous) !== -1) {
      els.category.value = previous;
    }
  }

  /* ---------- Totals ---------- */
  function totalAmount() {
    var sum = state.transactions.reduce(function (acc, t) { return acc + t.amount; }, 0);
    return Math.round(sum * 100) / 100;
  }

  function totalsByCategory() {
    var totals = {};
    allCategories().forEach(function (c) { totals[c] = 0; });
    state.transactions.forEach(function (t) {
      totals[t.category] = (totals[t.category] || 0) + t.amount;
    });
    return totals;
  }

  /* ---------- Rendering ---------- */
  function sortedTransactions() {
    var items = state.transactions.slice();
    switch (state.sort) {
      case 'amount-desc':
        items.sort(function (a, b) { return b.amount - a.amount; });
        break;
      case 'amount-asc':
        items.sort(function (a, b) { return a.amount - b.amount; });
        break;
      case 'category':
        items.sort(function (a, b) {
          return a.category.localeCompare(b.category) || b.createdAt - a.createdAt;
        });
        break;
      default:
        items.sort(function (a, b) { return b.createdAt - a.createdAt; });
    }
    return items;
  }

  function renderBalance() {
    els.total.textContent = formatMoney(totalAmount());
  }

  function renderList() {
    els.list.innerHTML = '';
    var items = sortedTransactions();

    items.forEach(function (t) {
      var li = document.createElement('li');
      li.className = 'tx-item';

      var dot = document.createElement('span');
      dot.className = 'tx-dot';
      dot.style.backgroundColor = colorFor(t.category);

      var main = document.createElement('div');
      main.className = 'tx-main';

      var name = document.createElement('div');
      name.className = 'tx-name';
      name.textContent = t.name;

      var cat = document.createElement('div');
      cat.className = 'tx-category';
      cat.textContent = t.category;

      main.appendChild(name);
      main.appendChild(cat);

      var amount = document.createElement('div');
      amount.className = 'tx-amount';
      amount.textContent = formatMoney(t.amount);

      var del = document.createElement('button');
      del.type = 'button';
      del.className = 'delete-btn';
      del.textContent = 'Delete';
      del.setAttribute('data-id', t.id);
      del.setAttribute('aria-label', 'Delete ' + t.name);

      li.appendChild(dot);
      li.appendChild(main);
      li.appendChild(amount);
      li.appendChild(del);
      els.list.appendChild(li);
    });

    els.listEmpty.hidden = items.length > 0;
  }

  function surfaceColor() {
    return getComputedStyle(document.documentElement).getPropertyValue('--surface').trim() || '#ffffff';
  }

  function renderChart() {
    var totals = totalsByCategory();
    var labels = Object.keys(totals);
    var values = labels.map(function (l) { return Math.round(totals[l] * 100) / 100; });
    var colors = labels.map(colorFor);
    var sum = values.reduce(function (a, b) { return a + b; }, 0);
    var hasData = sum > 0;

    els.chartWrap.hidden = !hasData;
    els.chartEmpty.hidden = hasData;

    /* Legend with percentages (shown for every category) */
    els.legend.innerHTML = '';
    labels.forEach(function (label, i) {
      var li = document.createElement('li');
      var swatch = document.createElement('span');
      swatch.className = 'swatch';
      swatch.style.backgroundColor = colors[i];
      var text = document.createElement('span');
      text.textContent = label;
      var pct = document.createElement('span');
      pct.className = 'pct';
      var share = hasData ? (values[i] / sum) * 100 : 0;
      pct.textContent = (share === 0 ? '0' : share.toFixed(1)) + '%';
      li.appendChild(swatch);
      li.appendChild(text);
      li.appendChild(pct);
      els.legend.appendChild(li);
    });

    if (typeof Chart === 'undefined') {
      els.chartEmpty.hidden = false;
      els.chartEmpty.textContent = 'The chart library could not be loaded. Check your internet connection and reload.';
      els.chartWrap.hidden = true;
      return;
    }

    if (!chart) {
      chart = new Chart(els.canvas, {
        type: 'pie',
        data: {
          labels: labels,
          datasets: [{
            data: values,
            backgroundColor: colors,
            borderColor: surfaceColor(),
            borderWidth: 2
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: true,
          animation: { duration: 300 },
          plugins: {
            legend: { display: false },
            tooltip: {
              callbacks: {
                label: function (ctx) { return ' ' + ctx.label + ': ' + formatMoney(ctx.parsed); }
              }
            }
          }
        }
      });
    } else {
      chart.data.labels = labels;
      chart.data.datasets[0].data = values;
      chart.data.datasets[0].backgroundColor = colors;
      chart.data.datasets[0].borderColor = surfaceColor();
      chart.update();
    }
  }

  function renderAll() {
    renderBalance();
    renderList();
    renderChart();
  }

  /* ---------- Actions ---------- */
  function addTransaction(event) {
    event.preventDefault();

    var name = els.name.value.trim();
    var amountText = els.amount.value.trim();
    var category = els.category.value;
    var amount = parseFloat(amountText);

    if (!name || !amountText || !category) {
      els.formError.textContent = 'Please fill in item name, amount, and category.';
      return;
    }
    if (!isFinite(amount) || amount <= 0) {
      els.formError.textContent = 'Amount must be a number greater than 0.';
      return;
    }

    state.transactions.push({
      id: String(Date.now()) + Math.random().toString(36).slice(2, 7),
      name: name,
      amount: Math.round(amount * 100) / 100,
      category: category,
      createdAt: Date.now()
    });
    save(KEYS.transactions, state.transactions);

    els.formError.textContent = '';
    els.form.reset();
    els.name.focus();
    renderAll();
  }

  function deleteTransaction(event) {
    var button = event.target.closest('.delete-btn');
    if (!button) return;
    var id = button.getAttribute('data-id');
    state.transactions = state.transactions.filter(function (t) { return t.id !== id; });
    save(KEYS.transactions, state.transactions);
    renderAll();
  }

  function addCategory(event) {
    event.preventDefault();
    var name = els.newCategory.value.trim().replace(/\s+/g, ' ');

    if (!name) {
      els.catError.textContent = 'Enter a category name.';
      return;
    }
    var exists = allCategories().some(function (c) { return c.toLowerCase() === name.toLowerCase(); });
    if (exists) {
      els.catError.textContent = 'That category already exists.';
      return;
    }

    state.customCategories.push(name);
    save(KEYS.categories, state.customCategories);

    els.catError.textContent = '';
    els.newCategory.value = '';
    renderCategoryOptions();
    els.category.value = name;
    renderChart();
  }

  function changeSort() {
    state.sort = els.sort.value;
    save(KEYS.sort, state.sort);
    renderList();
  }

  /* ---------- Theme (dark / light) ---------- */
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    var dark = theme === 'dark';
    els.themeToggle.textContent = dark ? 'Light mode' : 'Dark mode';
    els.themeToggle.setAttribute('aria-pressed', String(dark));
    if (chart) {
      chart.data.datasets[0].borderColor = surfaceColor();
      chart.update();
    }
  }

  function toggleTheme() {
    var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    state.theme = next;
    save(KEYS.theme, next);
    applyTheme(next);
  }

  function initialTheme() {
    if (state.theme === 'dark' || state.theme === 'light') return state.theme;
    var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    return prefersDark ? 'dark' : 'light';
  }

  /* ---------- Init ---------- */
  function init() {
    var validSorts = ['newest', 'amount-desc', 'amount-asc', 'category'];
    if (validSorts.indexOf(state.sort) === -1) state.sort = 'newest';
    els.sort.value = state.sort;

    applyTheme(initialTheme());
    renderCategoryOptions();
    renderAll();

    els.form.addEventListener('submit', addTransaction);
    els.catForm.addEventListener('submit', addCategory);
    els.list.addEventListener('click', deleteTransaction);
    els.sort.addEventListener('change', changeSort);
    els.themeToggle.addEventListener('click', toggleTheme);
  }

  init();
})();
