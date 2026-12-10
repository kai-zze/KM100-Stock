-- ==============================================================================
-- KM100 SKILLS AND TRAINING CENTER, INC.
-- Migration 005: Granular RLS, Operational Tables & Server-Side Passkey Gate
-- ==============================================================================

-- 0. Ensure public.is_admin() helper exists (in case 003 was not run yet)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role = 'admin'
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

-- 1. Granular RLS for inventory_items (Admin-only DELETE)
DROP POLICY IF EXISTS "Allow authenticated write items" ON public.inventory_items;
DROP POLICY IF EXISTS "Allow authenticated insert items" ON public.inventory_items;
DROP POLICY IF EXISTS "Allow authenticated update items" ON public.inventory_items;
DROP POLICY IF EXISTS "Allow admin delete items" ON public.inventory_items;

CREATE POLICY "Allow authenticated insert items" ON public.inventory_items
    FOR INSERT TO authenticated WITH CHECK (true);

CREATE POLICY "Allow authenticated update items" ON public.inventory_items
    FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "Allow admin delete items" ON public.inventory_items
    FOR DELETE TO authenticated USING (public.is_admin());

-- 2. Audit Sessions Table & RLS
CREATE TABLE IF NOT EXISTS public.audit_sessions (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    facility_id TEXT NOT NULL DEFAULT 'fac-km100-stc',
    room_id TEXT NOT NULL DEFAULT 'ALL',
    room_name TEXT NOT NULL DEFAULT 'All Rooms',
    training_start_date TEXT NOT NULL DEFAULT '',
    training_end_date TEXT,
    created_by TEXT NOT NULL DEFAULT 'Property Custodian',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    payload JSONB DEFAULT '{}'::jsonb
);

ALTER TABLE public.audit_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow authenticated read audit_sessions" ON public.audit_sessions;
CREATE POLICY "Allow authenticated read audit_sessions" ON public.audit_sessions
    FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Allow authenticated insert audit_sessions" ON public.audit_sessions;
CREATE POLICY "Allow authenticated insert audit_sessions" ON public.audit_sessions
    FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Allow authenticated update audit_sessions" ON public.audit_sessions;
CREATE POLICY "Allow authenticated update audit_sessions" ON public.audit_sessions
    FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow admin delete audit_sessions" ON public.audit_sessions;
CREATE POLICY "Allow admin delete audit_sessions" ON public.audit_sessions
    FOR DELETE TO authenticated USING (public.is_admin());

-- 3. Borrow Tickets Table & RLS
CREATE TABLE IF NOT EXISTS public.borrow_tickets (
    id TEXT PRIMARY KEY,
    ticket_number TEXT NOT NULL,
    item_id TEXT NOT NULL,
    item_name TEXT NOT NULL DEFAULT '',
    facility_id TEXT NOT NULL DEFAULT 'fac-km100-stc',
    room_id TEXT NOT NULL DEFAULT '',
    room_name TEXT NOT NULL DEFAULT '',
    quantity NUMERIC NOT NULL DEFAULT 1,
    units TEXT NOT NULL DEFAULT 'pcs',
    student_name TEXT NOT NULL DEFAULT '',
    student_id_number TEXT,
    student_email TEXT,
    instructor_name TEXT NOT NULL DEFAULT '',
    instructor_email TEXT NOT NULL DEFAULT '',
    purpose TEXT NOT NULL DEFAULT '',
    expected_return_at TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending_instructor',
    requested_at TIMESTAMPTZ DEFAULT NOW(),
    approved_at TIMESTAMPTZ,
    approved_by TEXT,
    borrowed_at TIMESTAMPTZ,
    returned_at TIMESTAMPTZ,
    rejected_reason TEXT,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    payload JSONB DEFAULT '{}'::jsonb
);

ALTER TABLE public.borrow_tickets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow authenticated read borrow_tickets" ON public.borrow_tickets;
CREATE POLICY "Allow authenticated read borrow_tickets" ON public.borrow_tickets
    FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Allow authenticated insert borrow_tickets" ON public.borrow_tickets;
CREATE POLICY "Allow authenticated insert borrow_tickets" ON public.borrow_tickets
    FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Allow authenticated update borrow_tickets" ON public.borrow_tickets;
CREATE POLICY "Allow authenticated update borrow_tickets" ON public.borrow_tickets
    FOR UPDATE TO authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow admin delete borrow_tickets" ON public.borrow_tickets;
CREATE POLICY "Allow admin delete borrow_tickets" ON public.borrow_tickets
    FOR DELETE TO authenticated USING (public.is_admin());

-- 4. Custodian Notifications Table & RLS
CREATE TABLE IF NOT EXISTS public.custodian_notifications (
    id TEXT PRIMARY KEY,
    ticket_id TEXT NOT NULL,
    ticket_number TEXT NOT NULL DEFAULT '',
    type TEXT NOT NULL DEFAULT 'approved_borrow',
    title TEXT NOT NULL DEFAULT '',
    message TEXT NOT NULL DEFAULT '',
    item_name TEXT NOT NULL DEFAULT '',
    student_name TEXT NOT NULL DEFAULT '',
    room_name TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    read BOOLEAN NOT NULL DEFAULT FALSE
);

ALTER TABLE public.custodian_notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow admin read custodian_notifications" ON public.custodian_notifications;
CREATE POLICY "Allow admin read custodian_notifications" ON public.custodian_notifications
    FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "Allow authenticated insert custodian_notifications" ON public.custodian_notifications;
CREATE POLICY "Allow authenticated insert custodian_notifications" ON public.custodian_notifications
    FOR INSERT TO authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Allow admin update custodian_notifications" ON public.custodian_notifications;
CREATE POLICY "Allow admin update custodian_notifications" ON public.custodian_notifications
    FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Allow admin delete custodian_notifications" ON public.custodian_notifications;
CREATE POLICY "Allow admin delete custodian_notifications" ON public.custodian_notifications
    FOR DELETE TO authenticated USING (public.is_admin());

-- 5. Inventory Logs Table & Append-Only RLS
CREATE TABLE IF NOT EXISTS public.inventory_logs (
    id TEXT PRIMARY KEY,
    item_id TEXT NOT NULL,
    item_name TEXT NOT NULL DEFAULT '',
    facility_id TEXT NOT NULL DEFAULT 'fac-km100-stc',
    room_id TEXT NOT NULL DEFAULT '',
    action TEXT NOT NULL DEFAULT 'updated',
    previous_qty NUMERIC NOT NULL DEFAULT 0,
    new_qty NUMERIC NOT NULL DEFAULT 0,
    qty_delta NUMERIC NOT NULL DEFAULT 0,
    timestamp TIMESTAMPTZ DEFAULT NOW(),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.inventory_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow authenticated read inventory_logs" ON public.inventory_logs;
CREATE POLICY "Allow authenticated read inventory_logs" ON public.inventory_logs
    FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "Allow authenticated insert inventory_logs" ON public.inventory_logs;
CREATE POLICY "Allow authenticated insert inventory_logs" ON public.inventory_logs
    FOR INSERT TO authenticated WITH CHECK (true);

-- 6. Server-Side Institutional Passkeys Table (No direct client RLS access)
CREATE TABLE IF NOT EXISTS public.institutional_passkeys (
    role TEXT PRIMARY KEY CHECK (role IN ('admin', 'staff', 'instructor')),
    passkey_normalized TEXT NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.institutional_passkeys ENABLE ROW LEVEL SECURITY;

INSERT INTO public.institutional_passkeys (role, passkey_normalized)
VALUES
    ('admin', 'km1002026'),
    ('staff', 'km100staff2026'),
    ('instructor', 'km100instructor2026')
ON CONFLICT (role) DO NOTHING;

CREATE OR REPLACE FUNCTION public.rotate_institutional_passkeys(
    p_admin_passkey TEXT DEFAULT NULL,
    p_staff_passkey TEXT DEFAULT NULL,
    p_instructor_passkey TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Only the Property Custodian can rotate institutional passkeys.';
    END IF;

    IF p_admin_passkey IS NOT NULL AND length(trim(p_admin_passkey)) >= 6 THEN
        UPDATE public.institutional_passkeys
        SET passkey_normalized = lower(regexp_replace(trim(p_admin_passkey), '[-\s]', '', 'g')),
            updated_at = NOW()
        WHERE role = 'admin';
    END IF;

    IF p_staff_passkey IS NOT NULL AND length(trim(p_staff_passkey)) >= 6 THEN
        UPDATE public.institutional_passkeys
        SET passkey_normalized = lower(regexp_replace(trim(p_staff_passkey), '[-\s]', '', 'g')),
            updated_at = NOW()
        WHERE role = 'staff';
    END IF;

    IF p_instructor_passkey IS NOT NULL AND length(trim(p_instructor_passkey)) >= 6 THEN
        UPDATE public.institutional_passkeys
        SET passkey_normalized = lower(regexp_replace(trim(p_instructor_passkey), '[-\s]', '', 'g')),
            updated_at = NOW()
        WHERE role = 'instructor';
    END IF;

    RETURN TRUE;
END;
$$;

GRANT EXECUTE ON FUNCTION public.rotate_institutional_passkeys(TEXT, TEXT, TEXT) TO authenticated;

-- 7. Enforce server-side passkey validation inside handle_new_user() trigger
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
    requested_role TEXT := COALESCE(new.raw_user_meta_data->>'role', 'staff');
    requested_facility TEXT := COALESCE(new.raw_user_meta_data->>'facility_id', 'fac-km100-stc');
    submitted_passkey TEXT := lower(regexp_replace(COALESCE(new.raw_user_meta_data->>'passkey', ''), '[-\s]', '', 'g'));
    assigned_role TEXT := 'staff';
    expected_passkey TEXT;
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

    SELECT passkey_normalized INTO expected_passkey
    FROM public.institutional_passkeys
    WHERE role = assigned_role;

    IF expected_passkey IS NOT NULL AND submitted_passkey <> expected_passkey THEN
        RAISE EXCEPTION 'Invalid institutional passkey for role %.', assigned_role;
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

-- 8. Enable Realtime on operational tables
DO $$
BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.audit_sessions, public.borrow_tickets, public.custodian_notifications, public.inventory_logs;
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;
