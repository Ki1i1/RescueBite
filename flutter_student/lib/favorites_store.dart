import 'package:flutter/services.dart';

class FavoritesStore {
  const FavoritesStore();

  static const _channel = MethodChannel('id.rescuebite.student/favorites');

  Future<Set<String>> load() async {
    try {
      return (await _channel.invokeListMethod<String>('load') ?? []).toSet();
    } on MissingPluginException {
      return {};
    } on PlatformException {
      return {};
    }
  }

  Future<void> save(Set<String> ids) async {
    try {
      await _channel.invokeMethod<void>('save', ids.toList(growable: false));
    } on MissingPluginException {
      // Allow preview and widget tests without an Android platform channel.
    } on PlatformException {
      // The current Flutter session can still keep favorites in memory.
    }
  }
}
