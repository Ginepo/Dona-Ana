# Doña Ana

A Spanish-language web app for a home food business. Customers browse available
dishes, choose a pickup date and time, and submit a pending order. The owner
can manage the menu, find orders, and organize preparation by pickup date.

## Local setup

1. Install Node.js 24 and clone this repository.
2. In the project folder, run `npm ci`.
3. Set `OWNER_PASSWORD` in the server environment to enable owner sign-in.
   Use a private password of at least 16 characters.
4. Run `npm start`. In Windows PowerShell, use `npm.cmd` if `npm` is blocked.
5. Optionally set `DAILY_ORDER_LIMIT` to a positive integer to cap orders per
   pickup date. Its default is 0 (no order-count cap). Item inventory still applies.
6. Open `http://localhost:3000/` for the menu or `/owner.html` for the owner panel.

## How to use it

- Customer: Choose an open date, add dishes, and submit the order with contact
  information and a pickup time. Keep the private order link from the confirmation
  to check progress.
- Owner: Sign in to manage dishes, find orders by name, phone, or order number,
  and choose a pickup date from the monthly calendar or date field. The preparation totals count items in pending and
  preparing orders. Mark an order preparing, ready, or collected as it moves
  through the kitchen. Cancel pending or preparing orders to return their units
  to availability. Photos can be JPG, PNG, or WebP up to 4 MB.

## Architecture and design patterns

- **Model–View–Controller (MVC).** Express controllers translate HTTP requests
  and responses, the model layer handles inventory, ordering, and SQLite
  storage, and the HTML/CSS/JavaScript views handle customer and owner
  interactions. Cart validation stays in the service layer so the cart quote
  and checkout use the same rules.
- **Repository.** `menuRepository` and `orderRepository` wrap the persistence
  operations used by the storefront. Checkout never assembles SQL in an HTTP
  handler. The repository makes inventory and order changes together and
  returns the existing confirmation when the same request is retried.

Checkout takes a SQLite write lock before checking the available units and the
daily order limit. Cancelling a pending or preparing order returns its stock
in the same transaction as the status change. A duplicate cancellation cannot
restore the units again. The customer's status token lives in the URL
fragment and goes to the status endpoint in an Authorization header. The
response includes the pickup and order status without customer contact details.

## Testing

Run `npm test -- --runInBand` on Node.js 24. Jest unit tests cover cart totals,
price changes, and quantity validation. Integration tests start Express against
a temporary SQLite database and check order creation and retry, daily limits,
owner access and logout, private order lookup, cancellation and stock
restoration, malformed JSON, and the health endpoint.

For a manual smoke test, use a separate local data directory and submit an
order with fictional contact details. Open its private link, look up the order
in the owner panel, change its status, and refresh the private link. Navigate the pickup calendar, select a date, and compare the preparation total against pending and preparing
orders.

## Deployment and CI/CD

- Build: `npm ci`
- Start: `npm start`
- Health check: `/health`
- `PORT` defaults to 3000 locally. Set a different port if 3000 is in use.
- `DATA_DIR` defaults to `data/`. Set it to a writable persistent directory
  on the host to keep orders, menu edits, and uploaded photos across deploys.
- Configure `/health` as the Render health-check path and check Render events and
  logs after each deployment.

The workflow in `.github/workflows/ci.yml` installs locked dependencies and
runs Jest on pull requests into `main` and pushes to `main`. A successful run
on `main` calls the Render deploy hook with the tested commit SHA.

To enable deployment, copy the Render service's deploy hook into the
`RENDER_DEPLOY_HOOK_URL` GitHub Actions secret. Set Render Auto-Deploy to
**Off** so the workflow controls release timing. Confirm the Actions deploy
job succeeds and check the same commit in Render's Events. The hook response
acknowledges the request. Render reports when the deployment is live.

## Troubleshooting

- **Owner sign-in fails:** verify the deployed service has an
  `OWNER_PASSWORD` of at least 16 characters. Redeploy after changing the
  variable. If login is temporarily limited, wait through the 15-minute
  window and retry once.
- **Date or stock errors:** change to an open pickup date and refresh the
  menu. A completed checkout reserves stock immediately. Check the configured
  daily order cap and pending orders for the selected date.
- **Lost orders after a deploy:** verify `DATA_DIR` points at the persistent
  mount before entering real orders. Use a SQLite-consistent backup and verify
  restoration in a separate local data directory.
- **CI deploy fails:** inspect the test job first, then verify the hook secret
  and that Render is linked to the correct repository and branch. Review
  startup logs for configuration errors and check `/health` after Render
  reports the service is live.

## MVP limitations

The app uses demo pickup hours and records unpaid pickup orders. Online payments
are outside the current implementation. Use
fictional customer information in the public demo.

## Live demo

[Open Doña Ana](https://dona-ana.onrender.com/)

### Customer menu and cart

![Customer menu and cart](docs/screenshots/menu-cart.png)

### Owner panel and pending orders

![Owner panel and pending orders](docs/screenshots/owner-orders.png)
