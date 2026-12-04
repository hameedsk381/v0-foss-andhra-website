-- Register the existing website programs without replacing any administrator records.
INSERT INTO "Program" ("id", "name", "title", "description", "color", "logo", "status", "displayOrder", "updatedAt")
VALUES
  ('website-fosstar', 'fosstar', 'FOSStar', 'Connect with students, developers, and institutions driving open source adoption across Andhra Pradesh.', '#0284c7', '/logos/fosstar-logo.png', 'active', 0, CURRENT_TIMESTAMP),
  ('website-fosserve', 'fosserve', 'FOSServe', 'Helping AP schools and government offices replace proprietary software with auditable, community-owned tools.', '#7c3aed', '/logos/fosserve-logo.png', 'active', 1, CURRENT_TIMESTAMP),
  ('website-fossync', 'fossync', 'FOSSynC', 'Start a student-led open source club in Andhra Pradesh with mentorship, workshops, and resources.', '#16a34a', '/logos/fossync-logo.png', 'active', 2, CURRENT_TIMESTAMP),
  ('website-fosstorm', 'fosstorm', 'FOSStorm', 'Community developers building Telugu NLP, offline education software, and civic tech — all freely licensed.', '#ea580c', '/logos/fosstorm-logo.png', 'active', 3, CURRENT_TIMESTAMP),
  ('website-fosstart', 'fosstart', 'FOSStart', 'Seed funding, mentorship, and a network for founders building products on open source foundations.', '#dc2626', '/logos/fosstart-logo.png', 'active', 4, CURRENT_TIMESTAMP),
  ('website-fossterage', 'fossterage', 'FOSSterage', 'Open datasets, research archives, and curated resources for Telugu-language computing and AI development.', '#2563eb', '/logos/fossterage-logo.png', 'active', 5, CURRENT_TIMESTAMP),
  ('website-fosspeaks', 'fosspeaks', 'FOSSpeaks', 'Speakers, workshops, and policy advocacy making the case for open source in AP institutions and government.', '#0891b2', '/logos/fosspeaks-logo.png', 'active', 6, CURRENT_TIMESTAMP)
ON CONFLICT ("name") DO NOTHING;
