DROP POLICY IF EXISTS "Authenticated users can insert audit logs" ON public.audit_logs;
CREATE POLICY "Users insert own audit logs" ON public.audit_logs FOR INSERT TO authenticated
WITH CHECK (user_id = (select auth.uid()));

DROP POLICY IF EXISTS "Authenticated users can create clubs" ON public.clubs;
CREATE POLICY "Users without club can create a club" ON public.clubs FOR INSERT TO authenticated
WITH CHECK ((select auth.uid()) IS NOT NULL AND public.get_user_club_id((select auth.uid())) IS NULL);

DROP POLICY IF EXISTS "Public insert parent subs" ON public.parent_subscriptions;

DROP POLICY IF EXISTS "Authenticated users can delete club logos" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can update club logos" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload club logos" ON storage.objects;
CREATE POLICY "Club members upload own club logo" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'club-logos' AND (storage.foldername(name))[1] = (select public.get_user_club_id((select auth.uid())))::text);
CREATE POLICY "Club members update own club logo" ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'club-logos' AND (storage.foldername(name))[1] = (select public.get_user_club_id((select auth.uid())))::text)
WITH CHECK (bucket_id = 'club-logos' AND (storage.foldername(name))[1] = (select public.get_user_club_id((select auth.uid())))::text);
CREATE POLICY "Club members delete own club logo" ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'club-logos' AND (storage.foldername(name))[1] = (select public.get_user_club_id((select auth.uid())))::text);

DROP POLICY IF EXISTS "Club members can read match frames" ON storage.objects;
DROP POLICY IF EXISTS "Club members can upload match frames" ON storage.objects;
CREATE POLICY "Club members read own match frames" ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'match-frames' AND left(name, 36) IN (
  SELECT m.id::text FROM public.matches m WHERE m.home_club_id = (select public.get_user_club_id((select auth.uid())))));
CREATE POLICY "Club members upload own match frames" ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'match-frames' AND left(name, 36) IN (
  SELECT m.id::text FROM public.matches m WHERE m.home_club_id = (select public.get_user_club_id((select auth.uid())))));
CREATE POLICY "Club members update own match frames" ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'match-frames' AND left(name, 36) IN (
  SELECT m.id::text FROM public.matches m WHERE m.home_club_id = (select public.get_user_club_id((select auth.uid())))))
WITH CHECK (bucket_id = 'match-frames' AND left(name, 36) IN (
  SELECT m.id::text FROM public.matches m WHERE m.home_club_id = (select public.get_user_club_id((select auth.uid())))));

DROP POLICY IF EXISTS "Anon can read tracking data" ON storage.objects;
DROP POLICY IF EXISTS "Allow tracking reads" ON storage.objects;
DROP POLICY IF EXISTS "Club members can view tracking files" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can upload tracking data" ON storage.objects;
DROP POLICY IF EXISTS "Allow tracking uploads" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can update tracking data" ON storage.objects;
DROP POLICY IF EXISTS "Anon can upload tracking data" ON storage.objects;
DROP POLICY IF EXISTS "Authenticated users can read tracking data" ON storage.objects;
DROP POLICY IF EXISTS "Club members can upload tracking files" ON storage.objects;