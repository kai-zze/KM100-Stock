-- ==============================================================================
-- KM100 SKILLS AND TRAINING CENTER, INC.
-- Migration 006: Custodian-Provisioned Employee Accounts
-- ==============================================================================

-- Allow the Property Custodian (admin) to insert profile records when
-- provisioning Staff or Training Instructor accounts from the admin UI.
DROP POLICY IF EXISTS "Allow admin insert profiles" ON public.profiles;
CREATE POLICY "Allow admin insert profiles" ON public.profiles
    FOR INSERT TO authenticated WITH CHECK (
        public.is_admin()
        AND role IN ('staff', 'instructor')
        AND facility_id IN ('fac-km100-stc', 'fac-petc', 'fac-knoah-mari', 'fac-red-goose')
    );
