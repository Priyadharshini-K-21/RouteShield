from django.contrib import admin
from .models import RouteOption, Trip, TripCheckpoint

admin.site.register(Trip)
admin.site.register(RouteOption)
admin.site.register(TripCheckpoint)
