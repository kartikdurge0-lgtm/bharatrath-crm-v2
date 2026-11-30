-- BR CRM: Allow Holiday status in staff attendance.
-- Existing attendance records remain unchanged.

BEGIN;

ALTER TABLE public.staff_attendance
  DROP CONSTRAINT IF EXISTS staff_attendance_status_check;

ALTER TABLE public.staff_attendance
  ADD CONSTRAINT staff_attendance_status_check
  CHECK (
    status IN ('Present', 'Absent', 'Half Day', 'Leave', 'Holiday')
  );

COMMIT;