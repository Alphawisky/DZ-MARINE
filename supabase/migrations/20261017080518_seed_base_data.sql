/*
# DZ Marine — seed base data

1. Categories: boats, engines, equipment, spare parts, diving & fishing gear, services, rentals
2. Plans: Free, Basic, Pro, Premium
3. Site settings: monetization toggles
4. Directory: major Algerian fishing ports, rescue center 1054, safety instructions, documents
*/

INSERT INTO public.categories (slug, name_ar, name_fr, name_en, icon, sort_order) VALUES
  ('boats', 'قوارب وزوارق', 'Bateaux', 'Boats', 'ship', 1),
  ('engines', 'محركات بحرية', 'Moteurs marins', 'Marine Engines', 'cog', 2),
  ('equipment', 'تجهيزات بحرية', 'Équipements', 'Marine Equipment', 'anchor', 3),
  ('spare-parts', 'قطع غيار', 'Pièces détachées', 'Spare Parts', 'wrench', 4),
  ('fishing-gear', 'عتاد الصيد', 'Matériel de pêche', 'Fishing Gear', 'fish', 5),
  ('diving', 'الغطس', 'Plongée', 'Diving', 'waves', 6),
  ('electronics', 'إلكترونيات بحرية', 'Électronique marine', 'Marine Electronics', 'radio', 7),
  ('services', 'خدمات بحرية', 'Services', 'Marine Services', 'hammer', 8),
  ('rentals', 'كراء القوارب', 'Location de bateaux', 'Boat Rentals', 'calendar', 9)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.plans (name, name_ar, price, duration_days, max_listings, featured_slots, features, sort_order) VALUES
  ('Free', 'مجاني', 0, 30, 5, 0, '["5 active listings","30 days per listing","Standard support"]', 1),
  ('Basic', 'أساسي', 1500, 30, 15, 1, '["15 active listings","1 featured slot","Priority moderation"]', 2),
  ('Pro', 'احترافي', 3500, 30, 50, 3, '["50 active listings","3 featured slots","Store badge","Priority support"]', 3),
  ('Premium', 'مميز', 7000, 30, 200, 10, '["200 active listings","10 featured slots","Verified store","Dedicated support"]', 4)
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.site_settings (key, value) VALUES
  ('monetization', '{"subscriptions": true, "featured_listings": true, "featured_stores": true, "payments": true}'::jsonb)
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.directory_entries (type, name, wilaya, phone, address, sort_order) VALUES
  ('port', 'Port de pêche d''Alger', 'Alger', NULL, 'Alger Centre', 1),
  ('port', 'Port de pêche d''Oran (Sidi El Houari)', 'Oran', NULL, 'Sidi El Houari, Oran', 2),
  ('port', 'Port de pêche d''Annaba', 'Annaba', NULL, 'Annaba', 3),
  ('port', 'Port de pêche de Béjaïa', 'Béjaïa', NULL, 'Béjaïa', 4),
  ('port', 'Port de pêche de Ténès', 'Chlef', NULL, 'Ténès, Chlef', 5),
  ('port', 'Port de pêche de Mostaganem', 'Mostaganem', NULL, 'Mostaganem', 6),
  ('port', 'Port de pêche de Jijel', 'Jijel', NULL, 'Jijel', 7),
  ('port', 'Port de pêche de Skikda', 'Skikda', NULL, 'Skikda', 8),
  ('port', 'Port de pêche de Tizi Ouzou (Tigzirt)', 'Tizi Ouzou', NULL, 'Tigzirt', 9),
  ('port', 'Port de pêche de Boumerdès', 'Boumerdès', NULL, 'Boumerdès', 10),
  ('rescue_center', 'Centre de Recherche et de Sauvetage en Mer — 1054', NULL, '1054', 'Ligne d''urgence nationale, disponible 24h/24', 1),
  ('directorate', 'Direction des Services des Transports Maritimes (DSTM)', 'Alger', NULL, 'Alger', 1),
  ('directorate', 'Direction de la Pêche et des Ressources Halieutiques — Alger', 'Alger', NULL, 'Alger', 2),
  ('directorate', 'Direction de la Pêche — Oran', 'Oran', NULL, 'Oran', 3),
  ('directorate', 'Direction de la Pêche — Annaba', 'Annaba', NULL, 'Annaba', 4)
ON CONFLICT DO NOTHING;

INSERT INTO public.directory_entries (type, name, content, sort_order) VALUES
  ('safety', 'Vérifiez la météo maritime avant chaque sortie',
   'Consultez toujours le bulletin météo maritime avant de prendre la mer. Ne sortez pas en cas d''avis de coup de vent. / تحقق دائماً من حالة البحر قبل الإبحار. / Vérifiez la météo avant chaque sortie.', 1),
  ('safety', 'Portez toujours votre gilet de sauvetage',
   'Chaque personne à bord doit disposer d''un gilet de sauvetage homologué. Les enfants doivent le porter en permanence. / يجب أن يتوفر كل شخص على قارب نجاة معتمد.', 2),
  ('safety', 'Équipement de sécurité obligatoire à bord',
   'Gilets de sauvetage, fusées de détresse, extincteur, trousse de premiers soins, radio VHF chargée,副本. / التجهيزات الإلزامية: سترة نجاة، ألعاب نارية استغاثة، طفاية حريق، راديو.', 3),
  ('safety', 'Signalez toujours votre plan de navigation',
   'Informez un proche ou la capitainerie de votre itinéraire et de votre heure de retour estimée. / أبلغ شخصاً قريباً بخطة إبحارك.', 4),
  ('document', 'Carte de的能力 de navigation (permis bateau)',
   'Document obligatoire pour piloter un bateau de plaisance en Algérie. Délivré après formation et examen par les services maritimes.', 1),
  ('document', 'Livre de bord',
   'Document à bord consignant les sorties en mer, l''équipage et les événements de navigation.', 2),
  ('document', 'Licence de pêche',
   'Autorisation annuelle délivrée par la Direction de la Pêche pour exercer une activité de pêche professionnelle.', 3),
  ('document', 'Carte d''immatriculation du bateau',
   'Document attestant l''immatriculation du navire auprès des autorités maritimes. Obligatoire à bord.', 4)
ON CONFLICT DO NOTHING;
