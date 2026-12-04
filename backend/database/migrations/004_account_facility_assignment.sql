-- Account company assignment and KM100-only Training Instructor registration.

ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS facility_id TEXT;

UPDATE public.profiles
SET facility_id = 'fac-km100-stc'
WHERE facility_id IS NULL OR facility_id = '';

ALTER TABLE public.profiles
    ALTER COLUMN facility_id SET DEFAULT 'fac-km100-stc',
    ALTER COLUMN facility_id SET NOT NULL;

ALTER TABLE public.profiles
    DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles
    ADD CONSTRAINT profiles_role_check
    CHECK (role IN ('admin', 'staff', 'instructor'));

DROP POLICY IF EXISTS "Allow users insert own profile" ON public.profiles;
CREATE POLICY "Allow users insert own profile" ON public.profiles
    FOR INSERT TO authenticated WITH CHECK (
        auth.uid() = id
        AND facility_id IN ('fac-km100-stc', 'fac-petc', 'fac-knoah-mari', 'fac-red-goose')
        AND (
            role = 'staff'
            OR (role = 'instructor' AND facility_id = 'fac-km100-stc')
            OR (role = 'admin' AND facility_id = 'fac-km100-stc'
                AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE role = 'admin'))
        )
    );

DROP POLICY IF EXISTS "Allow users update own profile" ON public.profiles;
CREATE POLICY "Allow users update own profile" ON public.profiles
    FOR UPDATE TO authenticated
    USING (auth.uid() = id)
    WITH CHECK (
        auth.uid() = id
        AND role IS NOT DISTINCT FROM (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
        AND facility_id IS NOT DISTINCT FROM (SELECT p.facility_id FROM public.profiles p WHERE p.id = auth.uid())
    );

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
    requested_role TEXT := COALESCE(new.raw_user_meta_data->>'role', 'staff');
    requested_facility TEXT := COALESCE(new.raw_user_meta_data->>'facility_id', 'fac-km100-stc');
    assigned_role TEXT := 'staff';
BEGIN
    IF requested_facility NOT IN ('fac-km100-stc', 'fac-petc', 'fac-knoah-mari', 'fac-red-goose') THEN
        requested_facility := 'fac-km100-stc';
    END IF;

    IF requested_role = 'admin' AND requested_facility = 'fac-km100-stc'
       AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE role = 'admin') THEN
        assigned_role := 'admin';
    ELSIF requested_role = 'instructor' AND requested_facility = 'fac-km100-stc' THEN
        assigned_role := 'instructor';
    END IF;

    INSERT INTO public.profiles (id, email, full_name, role, facility_id)
    VALUES (
        new.id,
        new.email,
        COALESCE(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
        assigned_role,
        requested_facility
    )
    ON CONFLICT (id) DO UPDATE SET
        email = EXCLUDED.email,
        full_name = EXCLUDED.full_name,
        updated_at = NOW();
    RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
