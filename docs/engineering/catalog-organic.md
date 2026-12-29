# Daily organic photos

Only the active owner can opt in or pause under /admin/automations/catalog. The server signs the command in the existing restricted audit log. The authenticated social cron checks the local 19:00–22:00 window. At most one new catalog photo per ready account per Tbilisi date. A manual first Instagram publication consumes the same slot and must match the preview fingerprint. Pausing prevents new sends. Changes cannot undo a request already in transit. HOOMA_CATALOG_PAUSED=1 is an emergency stop. Rotation of CRON_SECRET invalidates the signed commands and photo URLs and requires a new opt-in.

## Scope and threat review

* Production only. The existing global and provider switches, account identity checks, review gates, and authenticated owner check are independent. A disabled network cannot block another. The separate Reels and video jobs keep their exact approval and license requirements. No bank, checkout, ad, printer, external AI or inbox API calls.
* A narrow list of everyday products must pass storefront visibility, active variants, production and catalog review plus commercial and media checks. Only catalog photos are reformatted. No generated substitute, music or offer. Controlled copy and bounded name and credit fields avoid customer text and arbitrary links.
* Use HTTPS on exact image hosts without redirects. Decode only limited static raster inputs. Recheck the catalog and active authorization before publishing. The private JPEG object is also a create-only daily lock. One-hour HMAC links bind the channel, slot and photo digest. Serve only matching private bytes. Storage reclaim is limited to this worker's expired objects from seven days prior.
* Store a signed intent before the first remote write. No retry of an ambiguous dispatch. Review the account manually for an uncertain result. TikTok processing is checked on subsequent evening ticks. No authorization headers, signed URLs or raw provider errors in diagnostics. No new SQL permissions or schemas.
* Current limitations include late provider completion, manual review of failed media, and reliance on platform permissions and the existing scheduler. Recheck account credentials before resuming. User-provided feedback on content selection should narrow or expand the reviewed themes.

## Catalog selection

Read the storefront by relevant title across categories. Apply the same eligibility and repetition checks to editorial picks as to the regular rotation. Skip attribution-specific or conflicting licenses. CC0 records or explicit permissions can have no public byline. All third-party media still require independently verified commercial and media rights and source provenance. Owner-only counters expose rejection stages without source URLs, credentials or customer data. The December 29 and 30 Facebook slots are reserved for Meta Planner.

## Social use and category campaigns

Signed owner consent for external materials is separate from activation. It defaults to off. For non-public-domain external photos both consent and a matching catalog_publication_reviews snapshot are necessary in addition to the storefront checks. Match reviewer, time, source identity, URL and platform. A rejected license cannot be overridden. Without suitable photos the worker may use Hooma's existing category creative for a non-empty collection once per week. Only allowlisted paths under public/homepage can be loaded. The December 31 Facebook slot also belongs to Meta Planner.
