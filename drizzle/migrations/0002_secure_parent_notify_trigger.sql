CREATE TABLE public.internal_secrets (
  name text PRIMARY KEY,
  value text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON public.internal_secrets FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.internal_secrets TO service_role;
ALTER TABLE public.internal_secrets ENABLE ROW LEVEL SECURITY;

INSERT INTO public.internal_secrets (name, value)
VALUES ('parent_notify', encode(extensions.gen_random_bytes(32), 'hex'));

CREATE OR REPLACE FUNCTION public.notify_match_completed()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _url text := 'https://jlccxvxcaqrdwraboadp.supabase.co';
  _secret text;
BEGIN
  IF (TG_OP = 'UPDATE'
      AND NEW.status IN ('done', 'completed')
      AND COALESCE(OLD.status, '') NOT IN ('done', 'completed')) THEN
    BEGIN
      SELECT value INTO _secret FROM public.internal_secrets WHERE name = 'parent_notify';
      PERFORM net.http_post(
        url := _url || '/functions/v1/parent-notify',
        body := jsonb_build_object('match_id', NEW.id),
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'x-internal-secret', COALESCE(_secret, '')
        )
      );
    EXCEPTION WHEN OTHERS THEN
      RAISE WARNING 'parent-notify call failed: %', SQLERRM;
    END;
  END IF;
  RETURN NEW;
END;
$$;