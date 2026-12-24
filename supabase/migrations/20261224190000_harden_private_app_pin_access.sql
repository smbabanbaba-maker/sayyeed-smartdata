-- Protect stored transaction PIN hashes from direct client access.
-- PIN RPCs remain callable by authenticated users and validate auth.uid().
ALTER TABLE private.account_app_pins ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON FUNCTION public.has_my_app_pin() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_my_app_pin(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.verify_my_app_pin(text) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.has_my_app_pin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_my_app_pin(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_my_app_pin(text) TO authenticated;
