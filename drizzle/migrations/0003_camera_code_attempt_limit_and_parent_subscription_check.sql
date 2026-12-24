CREATE TABLE public.camera_code_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ip_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX camera_code_attempts_ip_created_idx ON public.camera_code_attempts (ip_hash, created_at);
CREATE INDEX camera_code_attempts_created_idx ON public.camera_code_attempts (created_at);
REVOKE ALL ON public.camera_code_attempts FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.camera_code_attempts TO service_role;
ALTER TABLE public.camera_code_attempts ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.create_parent_subscription(_player_id uuid, _email text, _name text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_club uuid;
  v_player_club uuid;
  v_email text := lower(btrim(coalesce(_email, '')));
  v_name text := nullif(left(btrim(coalesce(_name, '')), 80), '');
  v_token text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Anmeldung erforderlich' USING ERRCODE = '42501';
  END IF;

  v_club := public.get_user_club_id(v_uid);
  IF v_club IS NULL THEN
    RAISE EXCEPTION 'Kein Verein zugeordnet' USING ERRCODE = '42501';
  END IF;

  SELECT club_id INTO v_player_club FROM public.players WHERE id = _player_id;
  IF v_player_club IS NULL OR v_player_club <> v_club THEN
    RAISE EXCEPTION 'Spieler gehört nicht zu deinem Verein' USING ERRCODE = '42501';
  END IF;

  IF length(v_email) > 254 OR v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN
    RAISE EXCEPTION 'Bitte eine gültige E-Mail-Adresse eingeben' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.parent_subscriptions (player_id, club_id, parent_email, parent_name)
  VALUES (_player_id, v_club, v_email, v_name)
  ON CONFLICT (player_id, parent_email) DO NOTHING
  RETURNING manage_token INTO v_token;

  IF v_token IS NULL THEN
    RETURN jsonb_build_object('status', 'exists');
  END IF;
  RETURN jsonb_build_object('status', 'created', 'manage_token', v_token);
END;
$$;

REVOKE ALL ON FUNCTION public.create_parent_subscription(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_parent_subscription(uuid, text, text) TO authenticated, service_role;

DROP POLICY IF EXISTS "Club members manage parent subs" ON public.parent_subscriptions;
CREATE POLICY "Club members manage parent subs" ON public.parent_subscriptions
FOR ALL TO authenticated
USING (club_id = public.get_user_club_id(auth.uid()) OR public.is_super_admin(auth.uid()))
WITH CHECK (
  (club_id = public.get_user_club_id(auth.uid()) OR public.is_super_admin(auth.uid()))
  AND EXISTS (
    SELECT 1 FROM public.players p
    WHERE p.id = parent_subscriptions.player_id AND p.club_id = parent_subscriptions.club_id
  )
);