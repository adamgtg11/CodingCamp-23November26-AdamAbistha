# Design

## Files
- index.html: structure (balance, form, list, chart)
- css/style.css: styling, design tokens, light and dark themes
- js/app.js: state, localStorage, rendering, Chart.js integration

## Data model (localStorage)
- ebv.transactions: [{ id, name, amount, category, createdAt }]
- ebv.customCategories: [string]
- ebv.sort: newest | amount-desc | amount-asc | category
- ebv.theme: light | dark

## Flow
User action -> update state -> save to localStorage -> renderAll (balance, list, chart).

## UI
- Total balance is the largest element on the page.
- Single column on mobile; list and chart side by side on wide screens.
- Text is inserted with textContent to avoid HTML injection.
