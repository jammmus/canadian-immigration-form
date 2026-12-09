# CRS Score Calculator (Express Entry)

A drop-in copy of IRCC's [CRS calculator](https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/express-entry/check-score.html):
the same questions, the same step-by-step flow and the same scores, including the rule changes that took effect on **November 3, 2026**
(high-wage occupations and the new "labour market integration factor").

It uses plain JavaScript, so it doesn't need a framework, jQuery or a build step.

| File | Purpose |
| --- | --- |
| `crs-calculator.js` | Questions, scoring and UI |
| `crs-calculator.css` | Styles (all scoped to `.crs-calc`, so they won't affect your site) |
| `index.html` | Demo page |

## Add it to your website

1. Upload `crs-calculator.js` and `crs-calculator.css` to your site.
2. Put this where you want the calculator to appear:

```html
<link rel="stylesheet" href="/path/to/crs-calculator.css">
<div data-crs-calculator></div>
<script src="/path/to/crs-calculator.js"></script>
```

**WordPress:** upload both files to the Media Library (or your theme folder), then paste the snippet into a *Custom HTML* block.
**Webflow / Squarespace / Wix:** host the two files, then paste the snippet into an *Embed* / *Code* block.

## Match your brand

Override the CSS variables anywhere after the stylesheet:

```css
.crs-calc {
  --crs-accent: #c8102e;        /* buttons, highlights, score card */
  --crs-accent-hover: #a50d26;
  --crs-accent-soft: #fdecee;   /* question-number badges */
  --crs-radius: 6px;
  --crs-font: "Inter", sans-serif; /* defaults to your site's font */
}
```

## Capture results (leads, analytics)

Every time a score is shown, the calculator fires a `crs:calculated` event:

```html
<script>
  document.addEventListener('crs:calculated', function (e) {
    console.log(e.detail.total);      // e.g. 477
    console.log(e.detail.breakdown);  // every sub-score
    console.log(e.detail.answers);    // everything the user picked
    // e.g. gtag('event', 'crs_score', { value: e.detail.total });
  });
</script>
```

## Keeping it accurate

IRCC changes the CRS rules from time to time. All point values are in the tables at the top of
`crs-calculator.js` (`AGE_POINTS`, `EDUCATION`, `FOL_POINTS`, `CANADIAN_WORK_POINTS`, and so on). The question
flow is the `FIELDS` list. If the official calculator changes, update those tables to match.

On December 8, 2026, 500 random sets of answers were scored by both this calculator and the official one.
All 500 matched exactly: the grand total and all four subtotals.

## Preview locally

```bash
python3 -m http.server 8765
```

Then open http://localhost:8765.
