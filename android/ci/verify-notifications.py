"""Doğrudan derlenmiş APK'nın birleştirilmiş manifestini denetler."""

import sys
from xml.etree import ElementTree

android = "{http://schemas.android.com/apk/res/android}"
manifest = ElementTree.parse(sys.stdin).getroot()
app = manifest.find("application")
if app is None:
    sys.exit("APK uygulama tanımı eksik")

permissions = {p.get(android + "name") for p in manifest.findall("uses-permission")}
if "android.permission.POST_NOTIFICATIONS" not in permissions:
    sys.exit("Bildirim izni eksik")

metadata = {e.get(android + "name"): e.get(android + "value") for e in app.findall("meta-data")}
for name, expected in {
    "firebase_messaging_installation_id_enabled": "true",
    "firebase_messaging_auto_init_enabled": "false",
    "firebase_analytics_collection_enabled": "false",
}.items():
    if metadata.get(name) != expected:
        sys.exit(f"{name} değeri {expected} olmalı")

for service in app.findall("service"):
    if service.get(android + "name") != "tr.com.projearkadasim.PushService":
        continue
    actions = {a.get(android + "name") for a in service.findall("intent-filter/action")}
    if service.get(android + "exported") == "false" and "com.google.firebase.MESSAGING_EVENT" in actions:
        break
else:
    sys.exit("Firebase bildirim servisi eksik veya dış erişime açık")

print("APK bildirim kontrolleri geçti.")
