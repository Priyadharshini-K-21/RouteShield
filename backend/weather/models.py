from django.db import models


class WeatherCache(models.Model):
    lat_rounded = models.FloatField()
    lon_rounded = models.FloatField()
    forecast_date = models.DateField()
    hourly_payload = models.JSONField()
    fetched_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=['lat_rounded', 'lon_rounded', 'forecast_date'],
                name='unique_weather_grid_day',
            )
        ]

    def __str__(self):
        return f"Weather({self.lat_rounded}, {self.lon_rounded}) @ {self.forecast_date}"
