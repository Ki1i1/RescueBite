import 'dart:convert';

import 'package:flutter/services.dart';

import 'api.dart';

class SessionStore {
  const SessionStore();

  static const _channel = MethodChannel('id.rescuebite.student/session');

  Future<StudentSession?> load() async {
    try {
      final saved = await _channel.invokeMethod<String>('load');
      if (saved == null) return null;
      final data = jsonDecode(saved);
      if (data is! Map ||
          data['accessToken'] is! String ||
          data['id'] is! String ||
          data['email'] is! String) {
        return null;
      }
      return StudentSession(
        accessToken: data['accessToken'] as String,
        id: data['id'] as String,
        email: data['email'] as String,
        displayName: data['displayName'] is String
            ? data['displayName'] as String
            : null,
      );
    } on FormatException {
      return null;
    } on MissingPluginException {
      return null;
    } on PlatformException {
      return null;
    }
  }

  Future<void> save(StudentSession session) => _write(
    'save',
    jsonEncode({
      'accessToken': session.accessToken,
      'id': session.id,
      'email': session.email,
      'displayName': session.displayName,
    }),
  );

  Future<void> clear() => _write('clear');

  Future<void> _write(String method, [String? payload]) async {
    try {
      await _channel.invokeMethod<void>(method, payload);
    } on MissingPluginException {
      // Preview and widget tests can still use the in-memory session.
    } on PlatformException {
      // The server token can still be used for the current app session.
    }
  }
}
