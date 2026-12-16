from django.db import models


class GeocodeCache(models.Model):
    query_normalized = models.CharField(max_length=255, unique=True, db_index=True)
    display_name = models.CharField(max_length=500)
    latitude = models.FloatField()
    longitude = models.FloatField()
    provider = models.CharField(max_length=50)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.query_normalized} -> ({self.latitude}, {self.longitude})"
