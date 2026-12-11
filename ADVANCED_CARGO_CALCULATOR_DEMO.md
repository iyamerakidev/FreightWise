# FreightWise Advanced Cargo Calculator Demo

## Opening spiel

> Kapag iba-iba po ang laki ng cartons sa isang shipment, puwedeng ilagay ang bawat size bilang package group. Live ang total CBM at container utilization. Yung freight preview ay galing sa assigned rate at lane, kaya makikita agad kung anong bracket ang ginagamit.

## Demo setup

Use a fictional active client and an eligible CBM rate. For the exact freight example, configure a **SEA · Door to Port · CBM** Publish or Custom Rate for **Manila → Pampanga**. Use the **1–5 CBM** bracket at **₱950 per CBM**. For Minimum Fixed Bracket Pricing, the lower **0–1 CBM** bracket can use a ₱600 fixed charge. Confirm the new rate in the disposable demo workspace before opening the Shipping Calculator.

1. Open **Shipping Calculator** and select the fictional client, rate type and saved charge code. Select **Manila → Pampanga**.
2. Open **Advanced Cargo Calculator → Auto-Fill Demo**. Point out the two groups and the combined total.
3. Switch to **Meters** or **Inches**. Show the converted dimensions and the same **1.520 CBM**.
4. Duplicate Package 2 to reach **1.840 CBM**. Delete the duplicate to return to **1.520 CBM**. Add a blank package to show that the combined total and transfer wait for valid inputs, then delete it.
5. Show **20-ft Standard** utilization. For an overcapacity example, choose **Custom Capacity** and enter **1 CBM**. Expect **152.00%** utilization, **0.000 CBM** remaining and **0.520 CBM** excess. Return to **20-ft Standard**.
6. Show the **Freight Estimate** preview. Click **Use Calculated CBM**, then **Calculate Shipping**. Show the official estimate and Smart Rate Comparison. Add a valid actual weight before calculating if you want to compare KG-based alternatives.
7. Click **Reset** within the cargo card. Show the cleared package groups and the retained shipment configuration and transferred CBM.

| Item | Input | Expected result |
|---|---|---|
| Package 1 | 100 × 60 × 50 cm, 4 pieces | 1.200 CBM |
| Package 2 | 80 × 50 × 40 cm, 2 pieces | 0.320 CBM |
| Combined | Both groups | 6 pieces, 1.520 CBM |
| Container | 20-ft Standard at illustrative 33 CBM | 1.520 occupied, 31.480 remaining, 4.61% utilization |
| Freight | Eligible 1–5 CBM bracket at ₱950/CBM | ₱1,444.00 |

## Talk track

> Formula po natin in centimeters ay length × width × height × quantity, divided by one million. Three decimals lang ang nakikita sa cargo card, pero full precision ang ginagamit sa pagpili ng bracket. Kung exactly 1 CBM, nasa lower bracket pa rin. Sa Minimum Fixed Bracket Pricing, fixed amount ang first bracket. Sa susunod na bracket, quantity times rate na.

> Ang container graphic ay volume estimate. Kailangan pa ring i-check ang sukat ng bawat package, stacking rules, payload limits, at carrier requirements bago mag-load.

> Pag-click ng Use Calculated CBM, volume lang ang nililipat. Same client, charge code, route, pricing option at actual weight. Calculate Shipping pa rin ang gagamitin para sa official estimate at Smart Rate Comparison.

**Kung walang quote.** Check the selected rate, origin and destination, and available quantity brackets. Manual CBM entry remains available in Shipment Details.
