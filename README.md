# StockLine

Stock management with **QR code and barcode** generation, scanning, printing and **employee assignments**. Full CRUD, responsive from 375px phones to wide desktops, no build step, no backend.

**Live demo: https://ryadlagdim.github.io/stockline/**

| Dashboard | Codes | Scan |
|---|---|---|
| ![Dashboard](screenshots/desktop-dashboard.png) | ![QR and barcode](screenshots/desktop-codes.png) | ![Scan](screenshots/desktop-scan.png) |

| Phone: products | Phone: scan | Printed label |
|---|---|---|
| ![Products on a phone](screenshots/mobile-products.png) | ![Scan on a phone](screenshots/mobile-scan.png) | ![Label](screenshots/print-label.png) |

## Features

- **Products CRUD**: name, SKU, optional barcode, category, shelf location, quantity, minimum level, price. Search, category and status filters, pagination.
- **Stock movements**: stock in, stock out (never below zero), full history log.
- **QR codes and barcodes**: the QR code encodes the SKU. The barcode is EAN-13 when you enter a valid 13-digit code, otherwise Code 128. Download either as PNG.
- **Scan**: camera scanning (native `BarcodeDetector` where available for QR and barcodes, `jsQR` fallback for QR codes), or a USB/Bluetooth scanner or typing into the lookup box. A hit shows stock with quick +1 / -1, assign and edit.
- **Print**: labels in three sizes (50x30, 70x40, 100x60 mm) with copies, a printable stock list, and a signable assignment slip per employee.
- **Employees and assignments**: assign items to employees (stock goes down), return them (stock goes back up), and see what each person holds. Products or employees with open assignments cannot be deleted.
- **Import / export**: products as CSV (rows validated, bad rows reported, formula-injection safe on export), and full JSON backup and restore.
- **Dashboard**: stock value, restock list, recent activity, units held by employees.

## Run it

Open `index.html` through any static server, for example `npx serve .` or `python3 -m http.server`. Camera access needs HTTPS or localhost.

```
npm install     # dev only: puppeteer-core for the browser tests
npm test        # unit tests + browser checks at 375/768/1280 + CRUD/scan/print flow
```

The browser tests use the system Chrome at `/usr/bin/google-chrome`.

## Tests

- `test/store.test.js`: validation, CRUD, stock limits, assignments and returns, lookup, EAN-13 check digit, CSV round trip and formula safety, backup validation.
- `test/codes.test.js`: generated QR codes decode back to the SKU with the scanner library.
- `test/smoke.js`: every page at 375, 768 and 1280 px: no console errors, no horizontal overflow, no tiny tap targets.
- `test/flow.js`: create with validation errors, XSS attempt, search, codes dialog, overdraw blocked, assign and return, scan lookup by SKU and by EAN, persistence across reload, print.

## Security and limits (honest notes)

- All data lives in your browser's `localStorage`. There is **no login and no server**, so anyone with access to the browser profile can read and change it. For real multi-user use you need a backend with authentication.
- All user text is rendered with `textContent`, never as HTML. A strict Content-Security-Policy meta tag blocks inline scripts and remote resources. A meta tag is weaker than real response headers.
- Imports are size-limited and every row is validated. Backups are validated before they replace data.
- The camera is only used while the scanner page is open, and nothing leaves the device.

## Libraries (vendored in `vendor/`)

[qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 2.0.4 (MIT), [JsBarcode](https://github.com/lindell/JsBarcode) 3.12.3 (MIT), [jsQR](https://github.com/cozmo/jsQR) 1.4.0 (Apache-2.0).
