import 'package:flutter/services.dart';

import 'api.dart';

const _channel = MethodChannel('id.rescuebite.student/midtrans');

Future<void> openMidtransBrowser(String? paymentUrl) async {
  final url = Uri.tryParse(paymentUrl ?? '');
  if (url == null ||
      url.scheme != 'https' ||
      url.host != 'app.sandbox.midtrans.com' ||
      url.port != 443 ||
      url.userInfo.isNotEmpty ||
      !url.path.startsWith('/snap/')) {
    throw const ApiException(
      'Tautan pembayaran Midtrans Sandbox tidak valid.',
      status: 400,
    );
  }
  try {
    await _channel.invokeMethod<void>('open', url.toString());
  } on PlatformException {
    throw const ApiException(
      'Browser tidak dapat dibuka. Periksa browser perangkat, lalu coba lagi.',
      status: 400,
    );
  } on MissingPluginException {
    throw const ApiException(
      'Pembayaran Midtrans hanya bisa dibuka dari aplikasi Android.',
      status: 400,
    );
  }
}
