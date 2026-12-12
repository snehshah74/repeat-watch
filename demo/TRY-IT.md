# Try it: Work order desk (Fexa)

Live page: https://fexa-repeat-watch.snehshah74.workers.dev

Demo file: work-orders-demo.csv

## Steps

1. Open the page, go to **Your work orders**, and upload `work-orders-demo.csv`. The headers ("Work Order #", "Site", "Invoice Total") are not the sample's, so you should see them mapped.
2. Expected report: 50 completed visits, 6 repeat visits, $2,124 spent on repeats, 4 problems that came back: Store 52 reach-in freezer (3 visits), Store 9 dishwasher (3 visits), Store 140 rooftop unit, and one random wall-repair repeat.
3. Change the window (14, 30, 60 days) and see the clusters change.
4. Click **copy note** on a cluster to get a ready message for the vendor, and download the CSV.
5. Then type into the checker: "Store 52 the freezer is warm again, tech was here last week" and run the agent. Expected steps: looked at open orders, read recent visits, review submitted. It should flag the repeat.

## Note

Store numbers are normalised, so "Store 52", "#52" and "S0052" count as the same store.
