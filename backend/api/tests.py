from datetime import date, datetime, time, timedelta
from unittest.mock import patch

from django.contrib.auth.models import User
from django.test import TestCase
from django.utils import timezone
from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework.test import APIClient

from .models import Booking, Company, Room, RuleSet, Subscription, UserProfile
from .serializers import RuleSetSerializer


class BookingFlowTests(TestCase):
    def setUp(self):
        self.client = APIClient(SERVER_NAME='localhost')
        self.company = Company.objects.create(
            name='QA Corp',
            server_connection_id='qa-corp',
            status='active',
            service_from=date.today() - timedelta(days=1),
            service_to=date.today() + timedelta(days=30),
        )
        Subscription.objects.create(
            company=self.company,
            plan_name='QA',
            user_limit=20,
            start_date=date.today() - timedelta(days=1),
            end_date=date.today() + timedelta(days=30),
            status='active',
        )
        self.user = User.objects.create_user(
            username='qa-bookingflow@corp.com',
            email='qa-bookingflow@corp.com',
            password='employee123',
            first_name='Employee',
            last_name='User',
        )
        UserProfile.objects.create(user=self.user, role='employee', department='IT', company=self.company)
        self.room = Room.objects.create(
            company=self.company,
            name='Boardroom A',
            capacity=8,
            floor=3,
            building='HQ',
            equipment=['Projector', 'Whiteboard'],
            available_from=time(8, 0),
            available_to=time(20, 0),
            max_booking_hours=4,
            requires_approval=True,
        )
        RuleSet.objects.create(
            company=self.company,
            working_days=["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"],
            max_advance_days=365,
        )
        login = self.client.post('/api/auth/login/', {'email': 'qa-bookingflow@corp.com', 'password': 'employee123'}, format='json')
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {login.data['access']}")

    def test_booking_for_approval_room_becomes_pending(self):
        response = self.client.post('/api/bookings/', {
            'room': self.room.id,
            'title': 'Quarterly Review',
            'agenda': 'Discuss roadmap',
            'date': '2026-03-24',
            'start_time': '10:00',
            'end_time': '11:30',
            'participants': ['a@corp.com', 'b@corp.com'],
        }, format='json')

        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.data['status'], 'pending')

    def test_booking_cannot_exceed_available_hours(self):
        response = self.client.post('/api/bookings/', {
            'room': self.room.id,
            'title': 'Late Session',
            'date': '2026-03-24',
            'start_time': '19:00',
            'end_time': '21:00',
            'participants': [],
        }, format='json')

        self.assertEqual(response.status_code, 400)
        self.assertIn('can only be booked between', str(response.data))


class BookingCheckInWindowTests(TestCase):
    def setUp(self):
        self.client = APIClient(SERVER_NAME='localhost')
        self.company = Company.objects.create(
            name='Checkin Corp',
            server_connection_id='checkin-corp',
            status='active',
            service_from=date.today() - timedelta(days=1),
            service_to=date.today() + timedelta(days=30),
        )
        Subscription.objects.create(
            company=self.company,
            plan_name='QA',
            user_limit=10,
            start_date=date.today() - timedelta(days=1),
            end_date=date.today() + timedelta(days=30),
            status='active',
        )
        self.user = User.objects.create_user(
            username='checkin@corp.com',
            email='checkin@corp.com',
            password='checkin123',
            first_name='Check',
            last_name='In',
        )
        UserProfile.objects.create(user=self.user, role='employee', department='IT', company=self.company)
        self.room = Room.objects.create(
            company=self.company,
            name='Focus Room',
            capacity=4,
            floor=1,
            building='HQ',
            available_from=time(8, 0),
            available_to=time(20, 0),
            max_booking_hours=2,
        )
        self.client.force_authenticate(user=self.user)

    def _aware(self, booking_date, booking_time):
        return timezone.make_aware(
            datetime.combine(booking_date, booking_time),
            timezone.get_current_timezone(),
        )

    def test_future_booking_cannot_check_in_before_window(self):
        booking = Booking.objects.create(
            company=self.company,
            room=self.room,
            user=self.user,
            title='Future Meeting',
            date=date.today() + timedelta(days=1),
            start_time=time(10, 0),
            end_time=time(11, 0),
            status='upcoming',
        )

        with patch('api.views.timezone.localtime', return_value=self._aware(date.today(), time(12, 0))):
            response = self.client.post(f'/api/bookings/{booking.id}/check-in/')

        self.assertEqual(response.status_code, 403)
        self.assertIn('15 minutes before', str(response.data['error']))

    def test_check_in_allowed_within_fifteen_minutes_of_start(self):
        booking = Booking.objects.create(
            company=self.company,
            room=self.room,
            user=self.user,
            title='Soon Meeting',
            date=date.today(),
            start_time=time(10, 0),
            end_time=time(11, 0),
            status='upcoming',
        )

        with patch('api.views.timezone.localtime', return_value=self._aware(booking.date, time(9, 50))):
            response = self.client.post(f'/api/bookings/{booking.id}/check-in/')

        booking.refresh_from_db()
        self.assertEqual(response.status_code, 200)
        self.assertEqual(booking.status, 'checked-in')
        self.assertEqual(booking.check_in_time, time(9, 50))

    def test_check_in_rejected_after_meeting_end(self):
        booking = Booking.objects.create(
            company=self.company,
            room=self.room,
            user=self.user,
            title='Past Meeting',
            date=date.today(),
            start_time=time(10, 0),
            end_time=time(11, 0),
            status='upcoming',
        )

        with patch('api.views.timezone.localtime', return_value=self._aware(booking.date, time(11, 5))):
            response = self.client.post(f'/api/bookings/{booking.id}/check-in/')

        booking.refresh_from_db()
        self.assertEqual(response.status_code, 403)
        self.assertIn('after the meeting has ended', str(response.data['error']))
        self.assertEqual(booking.status, 'upcoming')


class RuleSetValidationTests(TestCase):
    def setUp(self):
        self.company = Company.objects.create(
            name='Rules Corp',
            server_connection_id='rules-corp',
            status='active',
            service_from=date.today() - timedelta(days=1),
            service_to=date.today() + timedelta(days=30),
        )
        self.rules = RuleSet.objects.create(
            company=self.company,
            working_hours_start=time(9, 0),
            working_hours_end=time(18, 0),
        )

    def test_rejects_inverted_working_hours(self):
        serializer = RuleSetSerializer(
            self.rules,
            data={'working_hours_start': '18:00', 'working_hours_end': '09:00'},
            partial=True,
        )
        self.assertFalse(serializer.is_valid())
        self.assertIn('Start time must be before end time', str(serializer.errors))

    def test_accepts_valid_working_hours(self):
        serializer = RuleSetSerializer(
            self.rules,
            data={'working_hours_start': '09:00', 'working_hours_end': '18:00'},
            partial=True,
        )
        self.assertTrue(serializer.is_valid(), serializer.errors)


class UserCustomFieldPersistenceTests(TestCase):
    def setUp(self):
        self.client = APIClient(SERVER_NAME='localhost')
        self.company = Company.objects.create(
            name='Users Corp',
            server_connection_id='users-corp',
            status='active',
            service_from=date.today() - timedelta(days=1),
            service_to=date.today() + timedelta(days=30),
        )
        Subscription.objects.create(
            company=self.company,
            plan_name='QA',
            user_limit=20,
            start_date=date.today() - timedelta(days=1),
            end_date=date.today() + timedelta(days=30),
            status='active',
        )
        self.admin = User.objects.create_user(
            username='users-admin@corp.com',
            email='users-admin@corp.com',
            password='admin123',
            first_name='Users',
            last_name='Admin',
        )
        UserProfile.objects.create(user=self.admin, role='admin', department='IT', company=self.company)
        self.client.force_authenticate(user=self.admin)

    def test_direct_user_create_persists_custom_fields(self):
        response = self.client.post('/api/users/', {
            'email': 'custom-create@corp.com',
            'first_name': 'Custom',
            'last_name': 'Create',
            'password': 'secret123',
            'role': 'employee',
            'department': 'QA',
            'custom_fields': {
                'Desk': 'A-12',
                'Skill': 'Python',
            },
        }, format='json')

        self.assertEqual(response.status_code, 201)
        profile = UserProfile.objects.get(user__email='custom-create@corp.com')
        self.assertEqual(profile.custom_fields, {'Desk': 'A-12', 'Skill': 'Python'})

    def test_user_update_merges_custom_fields(self):
        employee = User.objects.create_user(
            username='custom-update@corp.com',
            email='custom-update@corp.com',
            password='secret123',
            first_name='Custom',
            last_name='Update',
        )
        UserProfile.objects.create(
            user=employee,
            role='employee',
            department='QA',
            company=self.company,
            custom_fields={'Desk': 'B-10'},
        )

        response = self.client.patch(f'/api/users/{employee.id}/', {
            'custom_fields': {
                'Skill': 'Django',
            }
        }, format='json')

        self.assertEqual(response.status_code, 200)
        employee.profile.refresh_from_db()
        self.assertEqual(employee.profile.custom_fields, {'Desk': 'B-10', 'Skill': 'Django'})

    def test_bulk_upload_persists_unknown_columns_as_custom_fields(self):
        csv_data = (
            'Email,Name,Designation,Favorite Color,Office Code\n'
            'bulk-custom@corp.com,Bulk Custom,QA,Purple,HQ-22\n'
        )
        upload = SimpleUploadedFile('bulk_custom.csv', csv_data.encode('utf-8'), content_type='text/csv')

        response = self.client.post('/api/users/bulk-upload/', {'file': upload})

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['created'], 1)
        profile = UserProfile.objects.get(user__email='bulk-custom@corp.com')
        self.assertEqual(profile.department, 'QA')
        self.assertEqual(profile.custom_fields, {'Favorite Color': 'Purple', 'Office Code': 'HQ-22'})
