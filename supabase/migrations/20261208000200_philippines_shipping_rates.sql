BEGIN;

INSERT INTO public.shipping_zones (zone_name, shipping_fee, active)
VALUES
  ('Luzon', 30.00, true),
  ('Visayas', 80.00, true),
  ('Mindanao', 100.00, true)
ON CONFLICT (lower(zone_name)) DO UPDATE
SET shipping_fee = EXCLUDED.shipping_fee, active = true, updated_at = now();

WITH province_mapping (province_key, province_name, zone_name) AS (
  VALUES
  ('PSGC:140100000', 'Abra', 'Luzon'),
  ('PSGC:160200000', 'Agusan Del Norte', 'Mindanao'),
  ('PSGC:160300000', 'Agusan Del Sur', 'Mindanao'),
  ('PSGC:060400000', 'Aklan', 'Visayas'),
  ('PSGC:050500000', 'Albay', 'Luzon'),
  ('PSGC:060600000', 'Antique', 'Visayas'),
  ('PSGC:148100000', 'Apayao', 'Luzon'),
  ('PSGC:037700000', 'Aurora', 'Luzon'),
  ('PSGC:150700000', 'Basilan', 'Mindanao'),
  ('PSGC:030800000', 'Bataan', 'Luzon'),
  ('PSGC:020900000', 'Batanes', 'Luzon'),
  ('PSGC:041000000', 'Batangas', 'Luzon'),
  ('PSGC:141100000', 'Benguet', 'Luzon'),
  ('PSGC:087800000', 'Biliran', 'Visayas'),
  ('PSGC:071200000', 'Bohol', 'Visayas'),
  ('PSGC:101300000', 'Bukidnon', 'Mindanao'),
  ('PSGC:031400000', 'Bulacan', 'Luzon'),
  ('PSGC:021500000', 'Cagayan', 'Luzon'),
  ('PSGC:051600000', 'Camarines Norte', 'Luzon'),
  ('PSGC:051700000', 'Camarines Sur', 'Luzon'),
  ('PSGC:101800000', 'Camiguin', 'Mindanao'),
  ('PSGC:061900000', 'Capiz', 'Visayas'),
  ('PSGC:052000000', 'Catanduanes', 'Luzon'),
  ('PSGC:042100000', 'Cavite', 'Luzon'),
  ('PSGC:072200000', 'Cebu', 'Visayas'),
  ('PSGC:124700000', 'Cotabato', 'Mindanao'),
  ('PSGC:129804000', 'Cotabato City', 'Mindanao'),
  ('PSGC:118200000', 'Davao De Oro', 'Mindanao'),
  ('PSGC:112300000', 'Davao Del Norte', 'Mindanao'),
  ('PSGC:112400000', 'Davao Del Sur', 'Mindanao'),
  ('PSGC:118600000', 'Davao Occidental', 'Mindanao'),
  ('PSGC:112500000', 'Davao Oriental', 'Mindanao'),
  ('PSGC:168500000', 'Dinagat Islands', 'Mindanao'),
  ('PSGC:082600000', 'Eastern Samar', 'Visayas'),
  ('PSGC:067900000', 'Guimaras', 'Visayas'),
  ('PSGC:142700000', 'Ifugao', 'Luzon'),
  ('PSGC:012800000', 'Ilocos Norte', 'Luzon'),
  ('PSGC:012900000', 'Ilocos Sur', 'Luzon'),
  ('PSGC:063000000', 'Iloilo', 'Visayas'),
  ('PSGC:023100000', 'Isabela', 'Luzon'),
  ('PSGC:099701000', 'Isabela City', 'Mindanao'),
  ('PSGC:143200000', 'Kalinga', 'Luzon'),
  ('PSGC:013300000', 'La Union', 'Luzon'),
  ('PSGC:043400000', 'Laguna', 'Luzon'),
  ('PSGC:103500000', 'Lanao Del Norte', 'Mindanao'),
  ('PSGC:153600000', 'Lanao Del Sur', 'Mindanao'),
  ('PSGC:083700000', 'Leyte', 'Visayas'),
  ('PSGC:153800000', 'Maguindanao', 'Mindanao'),
  ('PSGC:174000000', 'Marinduque', 'Luzon'),
  ('PSGC:054100000', 'Masbate', 'Luzon'),
  ('PSGC:NCR', 'Metro Manila (NCR)', 'Luzon'),
  ('PSGC:104200000', 'Misamis Occidental', 'Mindanao'),
  ('PSGC:104300000', 'Misamis Oriental', 'Mindanao'),
  ('PSGC:144400000', 'Mountain Province', 'Luzon'),
  ('PSGC:064500000', 'Negros Occidental', 'Visayas'),
  ('PSGC:074600000', 'Negros Oriental', 'Visayas'),
  ('PSGC:084800000', 'Northern Samar', 'Visayas'),
  ('PSGC:034900000', 'Nueva Ecija', 'Luzon'),
  ('PSGC:025000000', 'Nueva Vizcaya', 'Luzon'),
  ('PSGC:175100000', 'Occidental Mindoro', 'Luzon'),
  ('PSGC:175200000', 'Oriental Mindoro', 'Luzon'),
  ('PSGC:175300000', 'Palawan', 'Luzon'),
  ('PSGC:035400000', 'Pampanga', 'Luzon'),
  ('PSGC:015500000', 'Pangasinan', 'Luzon'),
  ('PSGC:045600000', 'Quezon', 'Luzon'),
  ('PSGC:025700000', 'Quirino', 'Luzon'),
  ('PSGC:045800000', 'Rizal', 'Luzon'),
  ('PSGC:175900000', 'Romblon', 'Luzon'),
  ('PSGC:086000000', 'Samar', 'Visayas'),
  ('PSGC:128000000', 'Sarangani', 'Mindanao'),
  ('PSGC:076100000', 'Siquijor', 'Visayas'),
  ('PSGC:056200000', 'Sorsogon', 'Luzon'),
  ('PSGC:126300000', 'South Cotabato', 'Mindanao'),
  ('PSGC:086400000', 'Southern Leyte', 'Visayas'),
  ('PSGC:126500000', 'Sultan Kudarat', 'Mindanao'),
  ('PSGC:156600000', 'Sulu', 'Mindanao'),
  ('PSGC:166700000', 'Surigao Del Norte', 'Mindanao'),
  ('PSGC:166800000', 'Surigao Del Sur', 'Mindanao'),
  ('PSGC:036900000', 'Tarlac', 'Luzon'),
  ('PSGC:157000000', 'Tawi-Tawi', 'Mindanao'),
  ('PSGC:037100000', 'Zambales', 'Luzon'),
  ('PSGC:097200000', 'Zamboanga Del Norte', 'Mindanao'),
  ('PSGC:097300000', 'Zamboanga Del Sur', 'Mindanao'),
  ('PSGC:098300000', 'Zamboanga Sibugay', 'Mindanao')
)
INSERT INTO public.shipping_zone_provinces (province_key, province_name, zone_id)
SELECT mapping.province_key, mapping.province_name, zone.zone_id
FROM province_mapping AS mapping
JOIN public.shipping_zones AS zone
  ON lower(zone.zone_name) = lower(mapping.zone_name)
ON CONFLICT (province_key) DO UPDATE
SET province_name = EXCLUDED.province_name, zone_id = EXCLUDED.zone_id;

COMMIT;
