# Portfolio

Portfolio of Pranita Panchal, backend software engineer.
Live at https://portfolio-site-chi-plum.vercel.app/

Plain HTML, CSS and JavaScript. There is no framework and no build step.

## Things to try

- **Conduit AI card:** retry a payment 10 times, with and without idempotency.
- **CipherVault card:** type text and see it encrypted with real AES-256-GCM.
- **Infracore:** race a 6,000ms response against a ~40ms one.
- **How I built it:** `conduit.html` and `ciphervault.html` explain the design of each project and a bug it taught me about.
- **Ctrl K** opens a quick menu.
- **The room:** the window follows the time in Pune, the lamp switches light and dark mode, and the bug can be fixed. Requests run from the laptop through two API servers to a database. Break one server and traffic moves to the other; break both for a 503.

The demos run in the browser and call no server. The project demos are in `demos.js` and the pixel-art room is in `scene.js`.

## Run locally

Clone the repository and open `index.html` in a browser.

Brand icons are from Simple Icons.
