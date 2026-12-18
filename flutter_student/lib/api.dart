import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:math';

import 'package:flutter/foundation.dart';

const _apiUrl = String.fromEnvironment(
  'RESCUEBITE_API_URL',
  defaultValue: 'http://10.0.2.2:3100/api',
);

class ApiException implements Exception {
  const ApiException(this.message, {this.status});

  final String message;
  final int? status;

  bool get unauthorized => status == 401;
  bool get uncertain => status == null || status == 408 || status! >= 500;

  @override
  String toString() => message;
}

class RescueBiteApi {
  RescueBiteApi({String? baseUrl, HttpClient? client})
    : _base = Uri.parse((baseUrl ?? _apiUrl).replaceFirst(RegExp(r'/+$'), '')),
      _client = client ?? HttpClient() {
    _client.connectionTimeout = const Duration(seconds: 8);
  }

  final Uri _base;
  final HttpClient _client;

  Future<List<Offer>> offers() async {
    final rows = await _request('GET', '/mobile/offers');
    return (rows as List<dynamic>)
        .map(
          (row) => Offer.fromJson(row as Map<String, dynamic>, apiBase: _base),
        )
        .toList(growable: false);
  }

  Future<StudentSession> login(String email, String password) async {
    final data = await _object(
      'POST',
      '/auth/login',
      body: {'email': email.trim(), 'password': password},
    );
    return StudentSession.fromJson(data);
  }

  Future<StudentSession> register({
    required String displayName,
    required String email,
    required String password,
  }) async => StudentSession.fromJson(
    await _object(
      'POST',
      '/auth/register',
      body: {'displayName': displayName, 'email': email, 'password': password},
    ),
  );

  Future<StudentProfile> profile(String token) async => StudentProfile.fromJson(
    await _object('GET', '/mobile/profile', token: token),
  );

  Future<StudentSession> updateProfile(
    String token, {
    String? displayName,
    String? email,
    String? currentPassword,
    String? newPassword,
  }) async => StudentSession.fromJson(
    await _object(
      'PATCH',
      '/mobile/profile',
      token: token,
      body: {
        'displayName': ?displayName,
        'email': ?email,
        'currentPassword': ?currentPassword,
        'newPassword': ?newPassword,
      },
    ),
  );

  Future<void> logout(String token) async {
    await _request('POST', '/auth/logout', token: token);
  }

  Future<OrdersSnapshot> orders(String token) async {
    final data = await _object('GET', '/mobile/orders', token: token);
    return OrdersSnapshot(
      orders: (data['orders'] as List<dynamic>)
          .map((row) => StudentOrder.fromJson(row as Map<String, dynamic>))
          .toList(growable: false),
      mockPaymentsEnabled: data['mockPaymentsEnabled'] as bool,
    );
  }

  Future<OrderReceipt> checkout(
    String token,
    String offerId,
    int quantity,
    String requestKey,
  ) async {
    final data = await _object(
      'POST',
      '/mobile/orders',
      token: token,
      body: {
        'offerId': offerId,
        'quantity': quantity,
        'requestKey': requestKey,
      },
    );
    return OrderReceipt(
      orderId: data['orderId'] as String,
      status: data['status'] as String,
      totalPrice: data['totalPrice'] as int,
      pickupEnd: DateTime.parse(data['pickupEnd'] as String),
    );
  }

  Future<StudentOrder> pay(String token, String orderId) =>
      _changeOrder(token, orderId, 'mock-pay');

  Future<StudentOrder> cancel(String token, String orderId) =>
      _changeOrder(token, orderId, 'cancel');

  Future<StudentOrder> startMidtrans(String token, String orderId) =>
      _changeOrder(token, orderId, 'midtrans');

  Future<StudentOrder> checkPayment(String token, String orderId) =>
      _changeOrder(token, orderId, 'payment-status');

  Future<StudentOrder> _changeOrder(
    String token,
    String id,
    String action,
  ) async {
    return StudentOrder.fromJson(
      await _object(
        'POST',
        '/mobile/orders/${Uri.encodeComponent(id)}/$action',
        token: token,
      ),
    );
  }

  Future<Map<String, dynamic>> _object(
    String method,
    String resource, {
    String? token,
    Map<String, Object>? body,
  }) async {
    return await _request(method, resource, token: token, body: body)
        as Map<String, dynamic>;
  }

  Future<dynamic> _request(
    String method,
    String resource, {
    String? token,
    Map<String, Object>? body,
  }) async {
    final local = const {
      '10.0.2.2',
      '127.0.0.1',
      'localhost',
      '::1',
    }.contains(_base.host);
    if (_base.host.isEmpty ||
        _base.userInfo.isNotEmpty ||
        _base.hasQuery ||
        _base.hasFragment ||
        (_base.scheme != 'https' &&
            !(kDebugMode && local && _base.scheme == 'http'))) {
      throw const ApiException(
        'Alamat API tidak valid. Gunakan HTTPS, atau alamat emulator saat debug.',
        status: 400,
      );
    }

    HttpClientRequest? request;
    Future<dynamic> send() async {
      request = await _client.openUrl(method, Uri.parse('$_base$resource'));
      request!.followRedirects = false;
      request!.headers.set(HttpHeaders.acceptHeader, 'application/json');
      if (token != null) {
        request!.headers.set(HttpHeaders.authorizationHeader, 'Bearer $token');
      }
      if (body != null) {
        request!.headers.contentType = ContentType.json;
        request!.write(jsonEncode(body));
      }
      final response = await request!.close();
      final raw = await utf8.decoder.bind(response).join();
      final status = response.statusCode;
      if (status < 200 || status >= 300) {
        throw ApiException(_errorMessage(raw, status), status: status);
      }
      return raw.isEmpty ? null : jsonDecode(raw);
    }

    try {
      return await send().timeout(const Duration(seconds: 15));
    } on TimeoutException {
      request?.abort();
      throw const ApiException(
        'API tidak merespons. Coba lagi dalam beberapa saat.',
      );
    } on IOException {
      throw const ApiException(
        'Tidak bisa terhubung ke API RescueBite. Pastikan server lokal berjalan.',
      );
    } on FormatException {
      throw const ApiException('Respons API RescueBite tidak dapat dibaca.');
    }
  }

  String _errorMessage(String raw, int status) {
    if (status >= 500) return 'Server RescueBite sedang bermasalah.';
    try {
      final payload = jsonDecode(raw);
      if (payload is Map) {
        final message = payload['message'];
        if (message is String && message.isNotEmpty) return message;
        if (message is List && message.isNotEmpty) return message.join('. ');
      }
    } on FormatException {
      // A proxy can return a non-JSON error page.
    }
    return 'Permintaan ditolak oleh server (HTTP $status).';
  }

  void close() => _client.close(force: true);
}

class Offer {
  const Offer({
    required this.id,
    required this.name,
    required this.merchantName,
    required this.locationName,
    required this.normalPrice,
    required this.discountPrice,
    required this.availableStock,
    required this.pickupStart,
    required this.pickupEnd,
    this.photoUrl,
    this.description,
  });

  factory Offer.fromJson(Map<String, dynamic> json, {Uri? apiBase}) {
    final photo = json['photoUrl'] as String?;
    return Offer(
      id: json['id'] as String,
      name: json['name'] as String,
      merchantName: json['merchantName'] as String,
      locationName: json['locationName'] as String,
      normalPrice: json['normalPrice'] as int,
      discountPrice: json['discountPrice'] as int,
      availableStock: json['availableStock'] as int,
      pickupStart: DateTime.parse(json['pickupStart'] as String),
      pickupEnd: DateTime.parse(json['pickupEnd'] as String),
      photoUrl:
          photo != null &&
              apiBase != null &&
              photo.startsWith('/api/mobile/photos/')
          ? apiBase.resolve(photo).toString()
          : photo,
      description: json['description'] as String?,
    );
  }

  final String id, name, merchantName, locationName;
  final String? photoUrl, description;
  final int normalPrice, discountPrice, availableStock;
  final DateTime pickupStart, pickupEnd;
}

class StudentSession {
  const StudentSession({
    required this.accessToken,
    required this.id,
    required this.email,
    this.displayName,
  });

  factory StudentSession.fromJson(Map<String, dynamic> json) {
    final profile = StudentProfile.fromJson(
      json['user'] as Map<String, dynamic>,
    );
    return StudentSession(
      accessToken: json['accessToken'] as String,
      id: profile.id,
      email: profile.email,
      displayName: profile.displayName,
    );
  }

  final String accessToken, id, email;
  final String? displayName;
}

class StudentProfile {
  const StudentProfile({
    required this.id,
    required this.email,
    this.displayName,
  });

  factory StudentProfile.fromJson(Map<String, dynamic> json) {
    if (json['role'] != 'STUDENT') {
      throw const ApiException('Masuk dengan akun mahasiswa.', status: 403);
    }
    return StudentProfile(
      id: json['id'] as String,
      email: json['email'] as String,
      displayName: json['displayName'] as String?,
    );
  }

  final String id, email;
  final String? displayName;
}

class StudentOrder {
  const StudentOrder({
    required this.id,
    required this.productName,
    required this.merchantName,
    required this.locationName,
    required this.quantity,
    required this.totalPrice,
    required this.status,
    required this.pickupStart,
    required this.pickupEnd,
    required this.createdAt,
    this.offerId,
    this.pickupCode,
    this.paymentGateway,
    this.paymentUrl,
    this.paymentExpiresAt,
    this.canOpenPayment,
    this.canCancel,
  });

  factory StudentOrder.fromJson(Map<String, dynamic> json) => StudentOrder(
    id: json['id'] as String,
    offerId: json['offerId'] as String?,
    productName: json['productName'] as String,
    merchantName: json['merchantName'] as String,
    locationName: json['locationName'] as String,
    quantity: json['quantity'] as int,
    totalPrice: json['totalPrice'] as int,
    status: json['status'] as String,
    pickupStart: DateTime.parse(json['pickupStart'] as String),
    pickupEnd: DateTime.parse(json['pickupEnd'] as String),
    createdAt: DateTime.parse(json['createdAt'] as String),
    pickupCode: json['pickupCode'] as String?,
    paymentGateway: json['paymentGateway'] as String?,
    paymentUrl: json['paymentUrl'] as String?,
    paymentExpiresAt: DateTime.tryParse(
      json['paymentExpiresAt'] as String? ?? '',
    ),
    canOpenPayment: json['canOpenPayment'] as bool?,
    canCancel: json['canCancel'] as bool?,
  );

  final String id, productName, merchantName, locationName, status;
  final String? offerId, pickupCode, paymentGateway, paymentUrl;
  final DateTime? paymentExpiresAt;
  final bool? canOpenPayment, canCancel;

  bool get isMidtrans => paymentGateway == 'midtrans';
  bool get hasPaymentLink => paymentUrl?.isNotEmpty == true;
  bool get canOpenMidtrans =>
      canOpenPayment != false &&
      (paymentExpiresAt?.isAfter(DateTime.now()) ?? true);
  bool get canCancelPending => canCancel ?? (!isMidtrans || !hasPaymentLink);
  final int quantity, totalPrice;
  final DateTime pickupStart, pickupEnd, createdAt;
}

class OrdersSnapshot {
  const OrdersSnapshot({
    required this.orders,
    required this.mockPaymentsEnabled,
  });
  final List<StudentOrder> orders;
  final bool mockPaymentsEnabled;
}

class OrderReceipt {
  const OrderReceipt({
    required this.orderId,
    required this.status,
    required this.totalPrice,
    required this.pickupEnd,
  });
  final String orderId, status;
  final int totalPrice;
  final DateTime pickupEnd;
}

String newRequestKey() {
  final random = Random.secure();
  final bytes = List<int>.generate(16, (_) => random.nextInt(256));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  final hex = bytes
      .map((byte) => byte.toRadixString(16).padLeft(2, '0'))
      .join();
  return '${hex.substring(0, 8)}-${hex.substring(8, 12)}-${hex.substring(12, 16)}-${hex.substring(16, 20)}-${hex.substring(20)}';
}
