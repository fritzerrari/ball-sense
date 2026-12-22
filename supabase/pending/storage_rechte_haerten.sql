-- NICHT automatisch angewendet. Erst nach Freigabe als Migration ausführen.
-- Zweck: Spielfotos (Bucket match-frames) nur noch für den eigenen Verein lesbar und beschreibbar,
-- ungenutzter Bucket "tracking" ohne Zugriff für App-Nutzer und Anonyme.
-- Dateinamen in match-frames beginnen immer mit der Spiel-ID (36 Zeichen).
-- Edge Functions arbeiten mit service_role und sind nicht betroffen.

BEGIN;

DROP POLICY IF EXISTS "Club members can upload match frames" ON storage.objects;
CREATE POLICY "Club members can upload match frames" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'match-frames' AND EXISTS (
      SELECT 1 FROM public.matches m
      WHERE m.id::text = left(objects.name, 36)
        AND m.home_club_id = public.get_user_club_id(auth.uid())
    )
  );

DROP POLICY IF EXISTS "Club members can read match frames" ON storage.objects;
CREATE POLICY "Club members can read match frames" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'match-frames' AND EXISTS (
      SELECT 1 FROM public.matches m
      WHERE m.id::text = left(objects.name, 36)
        AND m.home_club_id = public.get_user_club_id(auth.uid())
    )
  );

DROP POLICY IF EXISTS "Club members can upload tracking files" ON storage.objects;
DROP POLICY IF EXISTS "Club members can view tracking files" ON storage.objects;
DROP POLICY IF EXISTS "Allow tracking uploads" ON storage.objects;
DROP POLICY IF EXISTS "Allow tracking reads" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can read tracking data" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can update tracking data" ON storage.objects;
DROP POLICY IF EXISTS "Anon can upload tracking data" ON storage.objects;
DROP POLICY IF EXISTS "Anon can read tracking data" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload tracking data" ON storage.objects;

COMMIT;
