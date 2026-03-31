from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('api', '0001_initial'),
    ]

    operations = [
        migrations.AlterField(
            model_name='booking',
            name='status',
            field=models.CharField(
                choices=[
                    ('pending', 'Pending Approval'),
                    ('upcoming', 'Upcoming'),
                    ('checked-in', 'Checked In'),
                    ('completed', 'Completed'),
                    ('cancelled', 'Cancelled'),
                    ('no-show', 'No Show'),
                ],
                default='upcoming',
                max_length=20,
            ),
        ),
    ]
