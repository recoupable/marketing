from pathlib import Path

WIDTH, HEIGHT, FPS = 1080, 1920, 24
ROOT = Path(__file__).resolve().parents[4]
FONT = ROOT / "node_modules" / "@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2"
MONO = ROOT / "node_modules" / "@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2"
INK, GREEN, PAPER, WHITE = "#132B26", "#153F34", "#F0F6EA", "#FFFFFF"
LIME, FADE, SLATE, BLUE = "#D6FF62", "#BDD2CA", "#47645F", "#007EBD"
# Illustrative inputs and review decisions. No customer records, endorsements or performance claims.
CASES = {
    "transfer": ("Catalog intake", "rights", [("Delivery ID", "US-A01"), ("Imported ID", "US-A10"), ("Next step", "Check the mapping")]),
    "balance": ("Royalty close", "finance", [("Source · USD", "12,400"), ("Import · USD", "12,100"), ("Difference", "$300 to review")]),
    "territory": ("Rights review", "rights", [("Deal A · UK", "Jan to Jun"), ("Deal B · UK", "May to Dec"), ("Overlap", "May and June")]),
    "diligence": ("Diligence", "finance", [("Model A", "8% growth"), ("Model B", "5% growth"), ("Check", "Source of forecast")]),
    "exceptions": ("Royalty close", "rights", [("Statement", "Line 174"), ("Difference", "$68.20"), ("Owner", "Royalties team")]),
    "forecast": ("Cash forecast", "finance", [("October earnings", "$24,000"), ("Paid to date", "$16,000"), ("Due in January", "$8,000")]),
    "spike": ("Catalog review", "finance", [("Statement total", "$35,000"), ("One-time sync", "$15,000"), ("Other income", "$20,000")]),
    "splits": ("Writer shares", "rights", [("Writer A", "60%"), ("Writer B", "50%"), ("Claimed", "110% · review")]),
    "license": ("License review", "rights", [("Request", "UK · July"), ("Master term", "Ends in June"), ("Action", "Seek renewal")]),
    "pilot": ("Royalty review", "rights", [("Baseline", "10 tracks"), ("Trial", "Same statement"), ("Compare", "Time and misses")]),
}
