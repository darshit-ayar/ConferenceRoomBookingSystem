"""
Management command: python manage.py seed_data
Seeds the MySQL database with initial rooms and demo users.
"""
from django.core.management.base import BaseCommand
from django.contrib.auth.models import User
from api.models import UserProfile, Room, Booking, Notification, AuditLog
from datetime import date, time, timedelta


def today(offset=0):
    return date.today() + timedelta(days=offset)


ROOMS = [
    dict(name='Horizon',  capacity=20, floor=5,  building='Tower A', equipment=['Projector','Video Conferencing','Whiteboard','Sound System'], available_from='08:00', available_to='20:00', max_booking_hours=4),
    dict(name='Zenith',   capacity=8,  floor=3,  building='Tower A', equipment=['Whiteboard','TV Screen','Video Conferencing'],                available_from='08:00', available_to='19:00', max_booking_hours=3),
    dict(name='Summit',   capacity=50, floor=10, building='Tower B', equipment=['Projector','Video Conferencing','Sound System','Whiteboard','Stage'], available_from='09:00', available_to='21:00', max_booking_hours=4, requires_approval=True),
    dict(name='Aurora',   capacity=12, floor=2,  building='Tower B', equipment=['TV Screen','Whiteboard','Video Conferencing'],                available_from='08:00', available_to='18:00', max_booking_hours=2),
    dict(name='Nexus',    capacity=6,  floor=1,  building='Tower A', equipment=['TV Screen','Whiteboard'],                                    available_from='07:00', available_to='22:00', max_booking_hours=2),
    dict(name='Vertex',   capacity=30, floor=7,  building='Tower C', equipment=['Projector','Whiteboard','Video Conferencing','Sound System'],available_from='08:00', available_to='20:00', max_booking_hours=4),
    dict(name='Apex',     capacity=4,  floor=4,  building='Tower C', equipment=['TV Screen'],                                                available_from='08:00', available_to='18:00', max_booking_hours=2),
    dict(name='Eclipse',  capacity=16, floor=6,  building='Tower B', equipment=['Projector','Whiteboard','Video Conferencing'],               available_from='08:00', available_to='19:00', max_booking_hours=4, status='maintenance'),
]

USERS = [
    dict(email='employee@corp.com', password='employee123', first='Alex',    last='Johnson',  role='employee', dept='Engineering'),
    dict(email='admin@corp.com',    password='admin123',    first='Sarah',   last='Williams', role='admin',    dept='Facilities'),
    dict(email='michael@corp.com',  password='pass123',     first='Michael', last='Chen',     role='employee', dept='Product'),
    dict(email='priya@corp.com',    password='pass123',     first='Priya',   last='Sharma',   role='employee', dept='Design'),
    dict(email='david@corp.com',    password='pass123',     first='David',   last='Kim',      role='employee', dept='Sales'),
]


class Command(BaseCommand):
    help = 'Seed MySQL database with demo rooms and users'

    def handle(self, *args, **options):
        self.stdout.write('🌱 Seeding database...')

        # Create superuser for Django admin
        if not User.objects.filter(username='superadmin').exists():
            su = User.objects.create_superuser('superadmin', 'superadmin@corp.com', 'SuperAdmin@2026')
            UserProfile.objects.get_or_create(user=su, defaults={'role': 'admin', 'department': 'IT'})
            self.stdout.write(f'  ✅ Superadmin created (login: superadmin / SuperAdmin@2026)')

        # Create users
        created_users = {}
        for u in USERS:
            user, created = User.objects.get_or_create(username=u['email'], defaults={
                'email': u['email'], 'first_name': u['first'], 'last_name': u['last'],
            })
            if created:
                user.set_password(u['password'])
                user.save()
            profile, _ = UserProfile.objects.get_or_create(user=user, defaults={'role': u['role'], 'department': u['dept']})
            created_users[u['email']] = user
            self.stdout.write(f"  ✅ User: {u['first']} {u['last']} ({u['role']})")

        has_operational_data = (
            Room.objects.exists()
            or Booking.objects.exists()
            or Notification.objects.exists()
            or AuditLog.objects.exists()
        )
        if has_operational_data:
            self.stdout.write(self.style.WARNING('  ⚠ Existing operational data found. Skipping demo room/booking reseed to preserve your changes.'))
            return

        # Create rooms
        created_rooms = {}
        for r in ROOMS:
            room, _ = Room.objects.get_or_create(
                name=r['name'],
                defaults=dict(
                    capacity=r['capacity'],
                    floor=r['floor'],
                    building=r['building'],
                    equipment=r['equipment'],
                    available_from=r.get('available_from', '08:00'),
                    available_to=r.get('available_to', '20:00'),
                    max_booking_hours=r.get('max_booking_hours', 4),
                    requires_approval=r.get('requires_approval', False),
                    status=r.get('status', 'active'),
                ),
            )
            created_rooms[r['name']] = room
            self.stdout.write(f"  🏢 Room: {room.name} ({room.capacity} pax, {room.building})")

        # Create sample bookings
        emp  = created_users.get('employee@corp.com')
        adm  = created_users.get('admin@corp.com')
        mich = created_users.get('michael@corp.com')
        priya= created_users.get('priya@corp.com')
        david= created_users.get('david@corp.com')

        bookings_data = [
            dict(room=created_rooms['Horizon'], user=emp,   title='Q2 Planning Session',  agenda='Review Q1 and set Q2 OKRs',      date=today(0), start_time='10:00', end_time='12:00', duration=2, participants=['Alex Johnson','Michael Chen','Priya Sharma'], status='upcoming'),
            dict(room=created_rooms['Zenith'],  user=emp,   title='1:1 with Manager',      agenda='Weekly sync',                    date=today(0), start_time='14:00', end_time='15:00', duration=1, participants=['Alex Johnson'], status='upcoming', is_recurring=True, recurring_type='weekly'),
            dict(room=created_rooms['Summit'],  user=mich,  title='All Hands Meeting',     agenda='Company-wide announcements',     date=today(1), start_time='09:00', end_time='11:00', duration=2, participants=['All Employees'], status='upcoming'),
            dict(room=created_rooms['Aurora'],  user=priya, title='Design Review',         agenda='Dashboard design approval',      date=today(-1),start_time='11:00', end_time='12:00', duration=1, participants=['Priya Sharma','Alex Johnson'], status='completed', check_in_time='11:05', check_out_time='12:03'),
            dict(room=created_rooms['Zenith'],  user=david, title='Client Presentation',   agenda='Sales demo',                     date=today(-1),start_time='15:00', end_time='16:00', duration=1, participants=['David Kim'], status='no-show'),
            dict(room=created_rooms['Vertex'],  user=mich,  title='Product Roadmap Review',agenda='H2 product planning',           date=today(2), start_time='13:00', end_time='16:00', duration=3, participants=['Michael Chen','Priya Sharma','David Kim'], status='upcoming'),
            dict(room=created_rooms['Horizon'], user=adm,   title='Board Meeting',         agenda='Quarterly board review',         date=today(3), start_time='09:00', end_time='13:00', duration=4, participants=['Sarah Williams'], status='upcoming'),
            dict(room=created_rooms['Nexus'],   user=priya, title='UX Brainstorm',         agenda='Feature ideation',               date=today(0), start_time='16:00', end_time='17:30', duration=1.5,participants=['Priya Sharma'], status='upcoming'),
        ]
        for b in bookings_data:
            st = b.pop('start_time'); et = b.pop('end_time')
            cin = b.pop('check_in_time', None); cout = b.pop('check_out_time', None)
            booking = Booking.objects.create(
                start_time=st, end_time=et,
                check_in_time=cin, check_out_time=cout,
                **b
            )
            self.stdout.write(f"  📅 Booking: {booking.title} ({booking.date})")

        # Create sample notifications for employee
        Notification.objects.create(user=emp, type='confirmation', title='Booking Confirmed', body='Q2 Planning Session in Horizon — Today 10:00–12:00')
        Notification.objects.create(user=emp, type='reminder',     title='Meeting in 30 minutes', body='1:1 with Manager in Zenith — Today 14:00–15:00', read=False)
        Notification.objects.create(user=emp, type='alert',        title='Room Auto-Released', body='Sales Call room released — no check-in (Yesterday)', read=True)

        # Sample audit logs
        AuditLog.objects.create(user=emp,  user_name='Alex Johnson',   action='BOOKING_CREATED',   entity='Booking', entity_id='1', detail='Created booking for Horizon — Q2 Planning Session')
        AuditLog.objects.create(user=adm,  user_name='Sarah Williams', action='ROOM_UPDATED',      entity='Room',    entity_id='8', detail='Changed Eclipse status to maintenance')
        AuditLog.objects.create(user=david,user_name='David Kim',      action='BOOKING_NO_SHOW',   entity='Booking', entity_id='5', detail='Auto-released Zenith — no check-in within 30 min')

        self.stdout.write(self.style.SUCCESS('\n✨ Database seeded successfully!'))
        self.stdout.write('   Employee login: employee@corp.com / employee123')
        self.stdout.write('   Admin login:    admin@corp.com / admin123')
        self.stdout.write('   Django Admin:   superadmin / SuperAdmin@2026')
