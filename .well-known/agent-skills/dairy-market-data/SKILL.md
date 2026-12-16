---
name: dairy-market-data
description: Read the public dairy commodity prices, futures curve and weekly market news published by aidairy.co.nz (Dairy Digital Twin), and explain the New Zealand farmgate milk price estimate.
---

# Dairy market data from aidairy.co.nz

Use this when you need recent dairy commodity prices (whole milk powder, skim milk powder, butter, AMF and more), the SGX-NZX futures curve, or a summary of dairy market news for New Zealand, China and global markets.

All data is public, read-only and needs no authentication. It is updated weekly.

## Prices

`GET https://aidairy.co.nz/data/prices.json`

- `asof`: date of the latest update.
- `rows`: each row is `[date, source, commodity, usd_per_t, note]`.
  - source: `gdt`, `nzx`, `usda`, `mmo`, `eex`, `clal` (GDT auctions, SGX-NZX futures, USDA Dairy Market News, EU Milk Market Observatory, EEX, CLAL).
  - commodity: `WMP`, `SMP`, `Butter`, `AMF`, `BMP`, `Whey`, `WPC`, `WPC80`, `Lactose`, `Casein`, `MPC`, `Lactoferrin`, `Cheddar`.
  - Prices are USD per tonne. EUR prices have been converted; the note gives the rate.
- `curve.com.{commodity}.{YYYY-MM}`: SGX-NZX futures settlement (or trade) price per contract month, USD/t.

For "the latest price", take the row with the most recent date for that source and commodity. Prefer `gdt` for New Zealand auction prices and `nzx` for the forward view.

## News

`GET https://aidairy.co.nz/data/news.json`

- `digest.points` / `digest.points_en`: three to five key points of the week (Chinese / English).
- `items[]`: `date`, `cat` (`price`, `nz`, `cn`, `global`, `co`), `title` / `title_en`, `sum` / `sum_en`, `url` (original article), `impact_en` (direction for powders and fats, when clear).

Always cite the original article `url`, not aidairy.co.nz, when quoting a news item.

## Milk price estimate

The platform estimates the New Zealand farmgate milk price in NZD per kg milk solids:
milk price = Σ (product yield × USD price) × exchange rate − processing cost, using a blend of a whole-milk stream (WMP) and a skim-and-fat stream (SMP, butter, AMF, BMP). Months already traded use GDT averages; later months use the futures curve. It is a planning estimate, not an official forecast. Details: https://aidairy.co.nz/milk-price-forecast/

## Limits

- Information only; not trading or investment advice.
- Company data in the platform's demo is modelled, not real.
