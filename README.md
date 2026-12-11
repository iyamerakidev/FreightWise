# FreightWise

React, Vite, and Tailwind CSS application for configurable freight pricing. Workspaces and published rates are stored in the browser.

## Activity #3

- Create, classify, and test rates in working drafts. Publish when the configuration is ready. Draft classifications and pricing stay separate from the published snapshot. Published charge codes and their freight and service modes are locked.
- Estimate KG or CBM freight, compare eligible rates, and simulate client negotiations. Comparison uses each candidate’s pricing option and configured quantity basis. Legacy rates use the explicitly selected option.
- Compatibility means an eligible rate has valid pricing for the configured lane, the shipment quantity is covered, and any requested freight and service modes match the rate. The company still needs to confirm port and airport eligibility, geographic service restrictions, and operational schedules. The demo does not assume any of those policies.

## Gemini setup on Windows

### 1. Create the credentials

1. In Google AI Studio, open **API keys**, choose the project for this demo, and select **Create API key**. Check the project's available tier and limits for `gemini-3.1-flash-lite`. The API key belongs in the server configuration. [Google AI Studio setup](https://aistudio.google.com/docs/get-started) · [Gemini pricing](https://aistudio.google.com/docs/pricing#gemini-3.1-flash-lite)
2. Generate a separate random token for **Copilot access token**. Use a password manager, or run the PowerShell command below to put a 256-bit token on the clipboard. Store it privately and clear the clipboard after use.

   ```powershell
   node -p "require('node:crypto').randomBytes(32).toString('hex')" | Set-Clipboard
   ```

### 2. Set the environment variables

In the inner `freightwise` folder with `package.json`, `vercel.json`, and `api/`, create a Git-ignored `.env.local` with the two local credentials. Use the values you generated in place of the placeholders.

```dotenv
GEMINI_API_KEY=replace-with-your-google-ai-studio-key
COPILOT_ACCESS_TOKEN=replace-with-your-generated-shared-token
```

| Variable | Local live test | Vercel Preview with live AI |
| --- | --- | --- |
| `GEMINI_API_KEY` | Required | Required |
| `COPILOT_ACCESS_TOKEN` | Required. Enter the same token in the Copilot panel. | Required. Use a separate Preview token. |
| `GEMINI_MODEL` | Optional. Defaults to `gemini-3.1-flash-lite`. Leave it unset or supply a supported Gemini model that accepts JSON-schema generation and the function's thinking configuration. | Same |
| `UPSTASH_REDIS_REST_URL` | Optional as a pair with the token below. Use the database's HTTPS REST endpoint. | Required |
| `UPSTASH_REDIS_REST_TOKEN` | Optional as a pair with the URL. Use a token with write access. | Required |
| `VERCEL_ENV` | Managed by Vercel. Local development can run with it unset or set to `development` by Vercel. | Enable access to Vercel system environment variables so the function receives `preview`. |

When the Upstash pair is configured, the function uses one shared **12 requests per 60 seconds** quota for each environment. The database must support Redis `EVAL` with `INCR` and `EXPIRE`. Use the REST endpoint and REST token from the database's connection details. Missing or unreachable quota configuration makes live Copilot unavailable in Preview and Production. Local development uses an in-process quota when both Upstash variables are omitted. If you reuse the same database for multiple FreightWise projects, they share a counter for the same environment. [Upstash REST API](https://upstash.com/docs/redis/features/restapi) · [Vercel system environment variables](https://vercel.com/docs/environment-variables/system-environment-variables)

### 3. Start the local Vercel runtime

From the inner project folder, sign in and link the intended Vercel project if needed. Run `npm.cmd ci` only if dependencies have yet to be installed. With an existing project, you can also set credentials under **Settings → Environment Variables → Development**. Use one source of configuration to avoid stale credentials.

```powershell
npm.cmd run dev:copilot
```

This command loads `.env.local` before starting Vercel Dev, so the local Node function inherits the server credentials. Use `http://127.0.0.1:3000` for the app and API. Stop any other FreightWise development server before starting it. Open **FreightWise Copilot**, enter the shared Copilot token, and enable **Send this prompt to Gemini**. The `npm.cmd run dev` and `npm.cmd run preview` commands serve the frontend. [Vercel CLI development](https://vercel.com/docs/cli/dev) · [Vercel environments](https://vercel.com/docs/deployments/environments)

### 4. Test each live Copilot workflow

For each request, verify the answer is labeled **Gemini**. If you use the browser Network panel, verify that `POST /api/copilot` returns HTTP 200 and that its response contains `fallback: false` and the expected `model`. Keep the request headers private. **Auto-Fill Sample Prompt** only fills the input. Select **Ask Copilot** to send the request.

| Feature | Local test |
| --- | --- |
| **Charge code** | Select **Charge code** and **Auto-Fill Sample Prompt**. The sample requests a publish rate for SEA, Door to Port, CBM, Fixed Bracket Pricing, and identifier BULK. Expect the preview `SEA_D2P_BULK`. Choose a different identifier if that code already exists. Click **Apply to Rate Form** and confirm. Verify the actual Publish Rate form fields. |
| **Shipping** | In the fictional demo workspace, ask “Calculate a shipment for client CLI-0001, from Romblon to Ormoc City, 330 kg. Use published charge code PUB-0001 with Minimum Fixed Bracket Pricing.” Verify the matched rate, click **Apply to Calculator**, and confirm. Check the route and **330 kg**, then select **Calculate Shipping**. FreightWise calculates the estimate locally. |
| **Diagnostics** | Open **Rate Diagnostics → Auto-Fill Demo → Run Diagnostics**. On a fresh workspace, the legacy published table provides an unclassified-rate warning. Use a filter that returns at least one finding. Open Copilot, select **Diagnostics → Auto-Fill Sample Prompt → Ask Copilot**. Verify the answer covers the filtered findings, prioritizes blockers when present, and offers manual review guidance. The feature cannot apply any changes. |

When **Rule-based fallback** appears after a live attempt, the panel describes the failure. Check the API response code and the sanitized logs in the Vercel Dev terminal. **401** indicates a rejected Copilot token, **429** indicates a Copilot or Gemini quota, and **503** indicates missing configuration or an unavailable quota store. **502** covers provider connection, service and response failures. **504** indicates a timeout at Gemini.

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
- Add, edit, and remove quantity brackets with consecutive whole-number KG ranges or decimal CBM ranges that share boundaries.
- Nationwide location selection: a curated 156-location list spanning provinces, NCR LGUs and selected cities (not the complete PSGC dataset or a real serviceability list).
- The Scenario Guide generates practice examples with a strategy filter. Use the shipment Auto-Fill Demo to copy an example into the calculator.
- Enter a route and quantity or load a demo shipment. Review the estimated charge and expandable pricing details, then copy or print the result.
- Responsive shadcn-style layout, Radix-based tabs and dialogs, searchable location controls, Lucide icons.
- Browser LocalStorage saves the workspace per browser and device. The Vercel function is used only for optional AI assistance.

## Pricing rules and assumptions
All rates are fictional demo values in PHP. They are not official J&T rates. Each strategy starts with 1–50, 51–100, 101–150 and 151–500 kg brackets. Minimum Fixed Bracket applies a fixed amount in the first bracket and multiplies shipment quantity by the bracket rate in subsequent brackets. Fixed Bracket multiplies shipment quantity by the bracket rate in every bracket. KG uses whole numbers with a first bracket starting at 1 kg. CBM uses positive decimal quantities and assigns an exact shared boundary to the lower bracket. Rates must be positive and have at most two decimal places. Additional charges and VAT are excluded. Custom route rates override zone defaults; deleting a custom route restores the default rather than blocking that route. Same-location shipments are permitted for local deliveries. The original whole-weight rule can produce a lower price at a bracket boundary; the rate page flags this without changing the formula. When brackets change, rates are inherited from old ranges and should be reviewed. The same scenario engine uses the current rate table. Locations are static; shipping is not guaranteed at every listed location.

## Test and build
```sh
npm test
npm run build
npm run preview
```
The Node tests cover pricing, eligibility, migration, and Copilot request and response handling. To smoke-test Vercel integration with a configured Gemini project, try each Copilot feature with fictional data and confirm rate or shipment details before applying them. The UI uses locally authored shadcn-style React wrappers and Radix primitives rather than a CLI-generated shadcn registry installation.

## Recommended Activity #3 demonstration

Use a separate browser profile with a fresh fictional workspace so your existing LocalStorage records and published rates remain untouched.

1. Open **Clients → Add Client → Auto-Fill Demo**. Review the fields and cancel to show that a demo fill does not save.
2. Open **Publish Rates → Create Rate Table → Auto-Fill Demo**. Show the AIR/KG configuration, generated code, and pricing option. Create the fictional draft, then use **Test Draft → Auto-Fill Demo** and calculate a KG estimate. Publish it manually only if you want it in the Shipping Calculator.
3. Open **Custom Rates → Create Rate Table → Auto-Fill Demo**. Show the SEA/CBM configuration and selected active client. Create the fictional draft. In **Test Draft**, fill a route using the shipment **Auto-Fill Demo**, then use the CBM calculator's own **Auto-Fill Demo** to transfer **0.06 CBM**. Calculate the draft estimate and publish it manually for the selected client.
4. In **Shipping Calculator**, use **Auto-Fill Demo** in **Pricing Configuration** to populate a complete eligible shipment. Calculate and show the automatic comparison. To demonstrate the new CBM code, select the client assigned to it, **Custom Rates**, and that code explicitly. Use the shipment and dimensions demos again. Adding valid weight and volume lets the comparison evaluate both charge bases.
5. Use **Auto-Fill Demo** in **Batch Calculator**, **Negotiation Simulator**, and **Rate Diagnostics**. Keep changes in the fictional demo workspace. Finish with the three Copilot checks above if the live API is configured.

## Vercel Preview readiness

The local Activity #3 workspace passed all 51 automated tests and the production build. The branch can be prepared for Preview, but the Activity #3 changes are still in the working tree and include untracked source and test files. A Git-based Preview needs a reviewed commit containing the intended changes. Keep secrets, build output, and local Vercel state out of that commit.

For an authorized Preview, confirm that the existing Git repository is connected to the intended Vercel project and that `activity-3` is outside its Production Branch. Set the Vite framework, `npm run build` build command, and `dist` output directory as specified in `vercel.json`. Select the directory containing that file as the Vercel root. If the Git repository is already rooted there, use the repository root. Configure the variables in **Settings → Environment Variables → Preview** for live Copilot and enable Vercel system variables. A push to a connected non-production branch can automatically create a Preview. Wait for explicit approval before any push, merge, or deploy. [Vercel Git deployments](https://vercel.com/docs/git) · [Vercel Preview environment](https://vercel.com/docs/deployments/environments)

## Remaining limitations

- Automated tests and browser testing with mocked Gemini responses passed. Live Gemini, the hosted Upstash quota store, and the Vercel Preview deployment have yet to be verified with real credentials.
- The Gemini and Upstash credentials stay server-side. The separate Copilot token is entered in the browser and sent to the same-origin API. Use a private connection and keep it out of screen recordings and shared browser traces. If external processing is enabled, Gemini receives the prompt and, for diagnostics, issue references, categories, and generic correction guidance. Client and rate matching run locally. Use fictional or authorized data.
- Workspace data is stored per browser profile and origin. Local, Preview, and Production URLs have independent data. Compatibility reflects configured lanes, rates, and quantities. Port and airport eligibility, actual serviceability, and operational schedules require company confirmation. Live maps depend on external services. The driving-route preview sends route coordinates to OSRM, map tiles are fetched from OpenStreetMap, and opening the full driving map sends the endpoints to Google Maps. These requests are separate from freight pricing.
