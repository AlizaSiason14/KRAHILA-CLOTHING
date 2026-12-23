# Inventory cost display

Recorded supplier receipts take priority and retain the quantity-weighted average received cost label. Pending purchases and the reserved sample supplier are excluded.

Where no real receipts exist, use the quantity-weighted cost from reconstructed history if imported. Otherwise display a numeric average unit cost using the approved rule: 60% of the product's quantity-weighted non-void, non-sample historical selling price. Products without qualifying sales use 60% of their current selling price. Round to currency cents. The Cost basis disclosure states the calculation method; no receipt is asserted or created. Loading and service errors remain visible rather than being converted to fallback values.

This display calculation does not write Supabase records, create supplier purchases, or change stock. New actual supplier receipts replace the calculated display automatically.
