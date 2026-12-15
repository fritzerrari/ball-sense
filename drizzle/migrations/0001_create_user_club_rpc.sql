CREATE OR REPLACE FUNCTION public.create_user_club(_name text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _user_id uuid := auth.uid();
  _club_id uuid;
  _clean_name text := NULLIF(btrim(_name), '');
BEGIN
  IF _user_id IS NULL THEN
    RAISE EXCEPTION 'Authentifizierung erforderlich';
  END IF;

  -- Serialize concurrent onboarding requests for this user's profile.
  PERFORM 1 FROM public.profiles WHERE user_id = _user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Benutzerprofil nicht gefunden';
  END IF;

  SELECT club_id INTO _club_id
  FROM public.profiles
  WHERE user_id = _user_id;

  IF _club_id IS NOT NULL THEN
    RETURN _club_id;
  END IF;

  INSERT INTO public.clubs (name)
  VALUES (COALESCE(_clean_name, 'Mein Verein'))
  RETURNING id INTO _club_id;

  UPDATE public.profiles
  SET club_id = _club_id
  WHERE user_id = _user_id;

  RETURN _club_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_user_club(text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_user_club(text) TO authenticated, service_role;