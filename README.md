# FreightWise
Smarter Freight Pricing — frontend-only React + Vite + Tailwind CSS app.

## Open locally (Windows)
1. Extract `freightwise.zip` to a folder such as Desktop. Open the inner `freightwise` folder (the one containing `package.json`) in VS Code.
2. Install Node.js 22 LTS if necessary: https://nodejs.org/en/download
3. In VS Code choose Terminal > New Terminal. Run `node -v` and `npm -v`.
4. Run `npm install` (requires internet; do not use `--force`).
5. Run `npm run dev` and open the local URL printed in the terminal (usually http://localhost:5173).
6. To stop the development server, press Ctrl+C.

If PowerShell blocks npm.ps1, switch the VS Code terminal profile to Command Prompt, or use `npm.cmd install` and `npm.cmd run dev`. If port 5173 is occupied, use the URL Vite prints. Do not open index.html by double-clicking.

## Features
- Two independent pricing strategies, inspired by the supplied Excel.
- Editable route rates, 16 zone defaults per strategy, search, pagination, duplicate, delete and reset.
- Add/edit/remove break weights with contiguous whole-number range validation.
- Nationwide location selection: a curated 156-location list spanning provinces, NCR LGUs and selected cities (not the complete PSGC dataset or a real serviceability list).
- A complete worked Scenario Guide with strategy filter and New Scenario button. It never fills the shipment form. No scenario-matching message or scoring.
- Manually enter origin, destination, strategy and actual weight; calculate Formula, Sample, Total. Copy and print the result.
- Responsive shadcn-style layout, Radix-based tabs and dialogs, searchable location controls, Lucide icons.
- Browser LocalStorage saves rate configurations automatically, per browser/device. No backend, login, database or paid API.

## Pricing rules and assumptions
All rates are fictional demo values in PHP. They are not official J&T rates. Each strategy starts with 1–50, 51–100, 101–150 and 151–500 kg brackets. Minimum Fixed Bracket: first bracket uses a fixed amount, subsequent brackets use actual weight × bracket rate. Fixed Bracket: every bracket uses actual weight × bracket rate. Whole-number weights only, first bracket starts at 1 kg, max weight comes from configuration. Rates must be positive and have at most two decimal places. Additional charges and VAT are excluded. Custom route rates override zone defaults; deleting a custom route restores the default rather than blocking that route. Same-location shipments are permitted for local deliveries. The original whole-weight rule can produce a lower price at a bracket boundary; the rate page flags this without changing the formula. When brackets change, rates are inherited from old ranges and should be reviewed. The same scenario engine uses the current rate table. Locations are static; shipping is not guaranteed at every listed location.

## Test and build
```sh
npm test
npm run build
npm run preview
```
The Node calculation tests do not require installed frontend dependencies. The source passed the calculation tests and JavaScript/JSX syntax checks when packaged. Npm registry access was unavailable in the packaging environment, so npm install, the production build and browser interaction testing must be completed locally. The UI uses locally authored shadcn-style React wrappers and Radix primitives rather than a CLI-generated shadcn registry installation.

## Deploy to Vercel
First run `npm run build` locally and confirm it succeeds. Create an empty GitHub repository called `freightwise` (do not initialize with README), then from the project folder run:
```sh
git init
git add .
git commit -m "Initial FreightWise frontend"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/freightwise.git
git push -u origin main
```
Replace YOUR_USERNAME with your actual username. Git may ask you to sign in or configure your name/email. Go to https://vercel.com/new, connect GitHub, import the repository and deploy with framework Vite, build command `npm run build`, output directory `dist`. No environment variables required. A `vercel.json` is included. The project is not already deployed.
