import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:rescuebite_student/api.dart';
import 'package:rescuebite_student/main.dart';
import 'package:rescuebite_student/midtrans_browser.dart';

void main() {
  testWidgets(
    'student creates an account and saves profile with a renewed session',
    (tester) async {
      tester.view.devicePixelRatio = 1;
      tester.view.physicalSize = const Size(412, 850);
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final api = _ProfileApi();
      addTearDown(api.close);
      const sessionChannel = MethodChannel('id.rescuebite.student/session');
      final messenger = tester.binding.defaultBinaryMessenger;
      String? savedSession;
      messenger.setMockMethodCallHandler(sessionChannel, (call) async {
        if (call.method == 'save') savedSession = call.arguments as String;
        return call.method == 'load' ? savedSession : null;
      });
      addTearDown(
        () => messenger.setMockMethodCallHandler(sessionChannel, null),
      );

      await tester.pumpWidget(RescueBiteApp(api: api));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Akun'));
      await tester.pumpAndSettle();
      await _tapInList(tester, find.text('Buat akun mahasiswa'));

      final fields = find.byType(TextFormField);
      await tester.enterText(fields.at(0), 'Rina Kampus');
      await tester.enterText(fields.at(1), 'rina@example.test');
      await tester.enterText(fields.at(2), 'daftar-sandi');
      final password = find.descendant(
        of: fields.at(2),
        matching: find.byType(EditableText),
      );
      expect(tester.widget<EditableText>(password).obscureText, isTrue);
      await _tapInList(tester, find.byTooltip('Tampilkan kata sandi'));
      expect(tester.widget<EditableText>(password).obscureText, isFalse);
      await _tapInList(tester, find.byTooltip('Sembunyikan kata sandi'));
      await _tapInList(tester, find.widgetWithText(FilledButton, 'Daftar'));

      expect(find.text('Rina Kampus'), findsOneWidget);
      expect(savedSession, contains('test-student-token'));
      await _tapInList(tester, find.text('Ubah profil'));
      await tester.enterText(fields.at(0), 'Rina Baru');
      await tester.enterText(fields.at(1), 'rina-baru@example.test');
      await tester.enterText(fields.at(2), 'sandi-baru');
      await tester.pumpAndSettle();
      await tester.enterText(fields.at(3), 'daftar-sandi');
      expect(find.byTooltip('Tampilkan kata sandi baru'), findsOneWidget);
      await _tapInList(tester, find.byTooltip('Tampilkan kata sandi saat ini'));
      final currentPassword = find.descendant(
        of: fields.at(3),
        matching: find.byType(EditableText),
      );
      expect(tester.widget<EditableText>(currentPassword).obscureText, isFalse);
      await _tapInList(tester, find.text('Simpan perubahan'));

      expect(api.updateCount, 1);
      expect(find.text('Rina Baru'), findsOneWidget);
      expect(find.text('rina-baru@example.test'), findsOneWidget);
      expect(savedSession, contains('new-session-token'));
      expect(savedSession, contains('Rina Baru'));
    },
  );

  testWidgets('student can sign in, retry checkout and reveal a pickup code', (
    tester,
  ) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(412, 850);
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final api = _StudentApi();
    addTearDown(api.close);

    await tester.pumpWidget(RescueBiteApp(api: api));
    await tester.pumpAndSettle();
    await _tapInList(tester, find.text(api.offer.name));
    await _tapInList(tester, find.text('Masuk untuk pesan'));

    final fields = find.byType(TextFormField);
    await tester.enterText(fields.at(0), 'student@example.test');
    await tester.enterText(fields.at(1), 'test-password');
    await tester.tap(find.widgetWithText(FilledButton, 'Masuk'));
    await tester.pumpAndSettle();
    expect(api.loginCount, 1);

    await _tapInList(tester, find.byTooltip('Tambah porsi'));
    await _tapInList(tester, find.text('Buat pesanan'));
    expect(
      find.textContaining('Status pesanan belum diketahui'),
      findsOneWidget,
    );
    await _tapInList(tester, find.text('Coba lagi'));

    expect(api.checkoutKeys, hasLength(2));
    expect(api.checkoutKeys[0], api.checkoutKeys[1]);
    expect(api.quantities, [2, 2]);
    expect(find.text('Menunggu pembayaran'), findsOneWidget);
    expect(find.text('Kode pengambilan'), findsNothing);

    await _tapInList(tester, find.text('Bayar simulasi'));
    await tester.tap(find.text('Konfirmasi bayar'));
    await tester.pumpAndSettle();
    expect(api.payCount, 1);
    expect(find.text('Siap diambil'), findsOneWidget);
    expect(find.text('Kode pengambilan'), findsOneWidget);
    expect(find.text(_StudentApi.pickupCode), findsOneWidget);
  });

  testWidgets('Midtrans opens Sandbox and checks status when returning', (
    tester,
  ) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(412, 850);
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final api = _MidtransStudentApi();
    addTearDown(api.close);
    const channel = MethodChannel('id.rescuebite.student/midtrans');
    const sessionChannel = MethodChannel('id.rescuebite.student/session');
    final messenger = tester.binding.defaultBinaryMessenger;
    final opened = <String>[];
    String? savedSession;
    messenger.setMockMethodCallHandler(sessionChannel, (call) async {
      if (call.method == 'save') savedSession = call.arguments as String;
      if (call.method == 'clear') savedSession = null;
      return call.method == 'load' ? savedSession : null;
    });
    messenger.setMockMethodCallHandler(channel, (call) async {
      expect(call.method, 'open');
      opened.add(call.arguments as String);
      return null;
    });
    addTearDown(() => messenger.setMockMethodCallHandler(channel, null));
    addTearDown(() => messenger.setMockMethodCallHandler(sessionChannel, null));

    await tester.pumpWidget(RescueBiteApp(api: api));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Pesanan'));
    await tester.pumpAndSettle();
    await _tapInList(tester, find.text('Masuk'));
    final fields = find.byType(TextFormField);
    await tester.enterText(fields.at(0), 'student@example.test');
    await tester.enterText(fields.at(1), 'test-password');
    await tester.tap(find.widgetWithText(FilledButton, 'Masuk'));
    await tester.pumpAndSettle();

    expect(find.text('Midtrans Sandbox · tanpa uang nyata'), findsOneWidget);
    expect(find.text('Batalkan'), findsOneWidget);
    await _tapInList(tester, find.text('Bayar via Midtrans'));
    expect(opened, [_MidtransStudentApi.snapUrl]);
    expect(api.startCount, 1);
    expect(find.text('Batalkan'), findsNothing);
    expect(find.text('Kode pengambilan'), findsNothing);

    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
    tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    await tester.pumpAndSettle();
    expect(find.text('Kode pengambilan'), findsNothing);

    api.settled = true;
    final reads = api.orderReads;
    await tester.pump(const Duration(seconds: 10));
    await tester.pumpAndSettle();
    expect(api.orderReads, greaterThan(reads));
    expect(api.statusCount, 0);
    expect(api.loginCount, 1);
    expect(api.startCount, 1);
    expect(find.text('Siap diambil'), findsOneWidget);
    expect(find.text(_StudentApi.pickupCode), findsOneWidget);

    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pumpWidget(RescueBiteApp(api: api));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Pesanan'));
    await tester.pumpAndSettle();
    expect(find.text(_StudentApi.pickupCode), findsOneWidget);
    expect(api.loginCount, 1);
  });

  testWidgets(
    'expired checkout can be ordered again through the active offer',
    (tester) async {
      tester.view.devicePixelRatio = 1;
      tester.view.physicalSize = const Size(412, 850);
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final api = _MidtransStudentApi()
        ..startCount = 1
        ..passedDeadline = true;
      addTearDown(api.close);

      await tester.pumpWidget(RescueBiteApp(api: api));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Pesanan'));
      await tester.pumpAndSettle();
      await _tapInList(tester, find.text('Masuk'));
      final fields = find.byType(TextFormField);
      await tester.enterText(fields.at(0), 'student@example.test');
      await tester.enterText(fields.at(1), 'test-password');
      await tester.tap(find.widgetWithText(FilledButton, 'Masuk'));
      await tester.pumpAndSettle();

      expect(find.text('Bayar via Midtrans'), findsNothing);
      await _tapInList(tester, find.text('Cek status pembayaran'));
      expect(find.text('Kedaluwarsa'), findsOneWidget);
      expect(find.text('Cek status pembayaran'), findsNothing);

      final offerLoads = api.offerLoads;
      await _tapInList(tester, find.text('Beli lagi'));
      expect(api.offerLoads, offerLoads + 1);
      expect(find.text('Detail penawaran'), findsOneWidget);
      expect(find.text('Buat pesanan'), findsOneWidget);
    },
  );

  test('external checkout only accepts Midtrans Sandbox URLs', () async {
    for (final url in [
      'https://app.midtrans.com/snap/real',
      'https://app.sandbox.midtrans.com.example.test/snap/redirect',
      'https://app.sandbox.midtrans.com@outside.example/snap/redirect',
      'http://app.sandbox.midtrans.com/snap/redirect',
      'https://app.sandbox.midtrans.com:444/snap/redirect',
      'https://app.sandbox.midtrans.com/elsewhere',
    ]) {
      await expectLater(openMidtransBrowser(url), throwsA(isA<ApiException>()));
    }
  });

  test('uploaded offer photos use the configured API host', () {
    final apiBase = Uri.parse('http://10.0.2.2:3100/api');
    final json = <String, dynamic>{
      'id': 'offer-1',
      'name': 'Porsi uji',
      'merchantName': 'Kantin',
      'locationName': 'Kampus',
      'normalPrice': 10000,
      'discountPrice': 7000,
      'availableStock': 1,
      'pickupStart': '2026-11-26T15:00:00Z',
      'pickupEnd': '2026-11-26T16:00:00Z',
      'photoUrl': '/api/mobile/photos/offer-1',
    };

    expect(
      Offer.fromJson(json, apiBase: apiBase).photoUrl,
      'http://10.0.2.2:3100/api/mobile/photos/offer-1',
    );
    json['photoUrl'] = 'https://example.test/legacy-photo.jpg';
    expect(
      Offer.fromJson(json, apiBase: apiBase).photoUrl,
      'https://example.test/legacy-photo.jpg',
    );
  });
}

Future<void> _tapInList(WidgetTester tester, Finder target) async {
  if (target.hitTestable().evaluate().isEmpty) {
    await tester.scrollUntilVisible(
      target,
      200,
      scrollable: find.byType(Scrollable).hitTestable().first,
    );
    await tester.pumpAndSettle();
  }
  await tester.tap(target);
  await tester.pumpAndSettle();
}

class _StudentApi extends RescueBiteApi {
  static const pickupCode = 'RB-TEST-42';
  static const _orderId = 'order-1';
  static const _token = 'test-student-token';
  final checkoutKeys = <String>[];
  final quantities = <int>[];
  int loginCount = 0;
  int payCount = 0;
  int offerLoads = 0;
  StudentOrder? _order;

  late final offer = Offer(
    id: 'offer-1',
    name: 'Nasi ayam kampus',
    merchantName: 'Kantin Kampus',
    locationName: 'Gedung A',
    normalPrice: 20000,
    discountPrice: 10000,
    availableStock: 4,
    pickupStart: DateTime.now(),
    pickupEnd: DateTime.now().add(const Duration(hours: 3)),
  );

  @override
  Future<List<Offer>> offers() async {
    offerLoads++;
    return [offer];
  }

  @override
  Future<StudentSession> login(String email, String password) async {
    loginCount++;
    expect(email, 'student@example.test');
    expect(password, 'test-password');
    return StudentSession(accessToken: _token, id: 'student-1', email: email);
  }

  @override
  Future<OrdersSnapshot> orders(String token) async {
    expect(token, _token);
    return OrdersSnapshot(orders: [?_order], mockPaymentsEnabled: true);
  }

  @override
  Future<OrderReceipt> checkout(
    String token,
    String offerId,
    int quantity,
    String requestKey,
  ) async {
    expect(token, _token);
    expect(offerId, offer.id);
    checkoutKeys.add(requestKey);
    quantities.add(quantity);
    _order ??= _makeOrder('PENDING_PAYMENT', quantity);
    if (checkoutKeys.length == 1) {
      throw const ApiException('Respons checkout terputus.');
    }
    return OrderReceipt(
      orderId: _orderId,
      status: _order!.status,
      totalPrice: _order!.totalPrice,
      pickupEnd: offer.pickupEnd,
    );
  }

  @override
  Future<StudentOrder> pay(String token, String orderId) async {
    expect(token, _token);
    expect(orderId, _orderId);
    payCount++;
    _order = _makeOrder('PAID', _order!.quantity, code: pickupCode);
    // The backend accepted payment. The UI should recover via the orders list.
    throw const ApiException('Respons pembayaran terputus.');
  }

  StudentOrder _makeOrder(
    String status,
    int quantity, {
    String? code,
    String gateway = 'mock',
    String? paymentUrl,
    DateTime? paymentExpiresAt,
    bool? canOpenPayment,
  }) {
    return StudentOrder(
      id: _orderId,
      offerId: offer.id,
      productName: offer.name,
      merchantName: offer.merchantName,
      locationName: offer.locationName,
      quantity: quantity,
      totalPrice: quantity * offer.discountPrice,
      status: status,
      pickupStart: offer.pickupStart,
      pickupEnd: offer.pickupEnd,
      createdAt: DateTime.now(),
      pickupCode: code,
      paymentGateway: gateway,
      paymentUrl: paymentUrl,
      paymentExpiresAt: paymentExpiresAt,
      canOpenPayment: canOpenPayment,
    );
  }
}

class _ProfileApi extends _StudentApi {
  int updateCount = 0;

  @override
  Future<StudentSession> register({
    required String displayName,
    required String email,
    required String password,
  }) async {
    expect(displayName, 'Rina Kampus');
    expect(email, 'rina@example.test');
    expect(password, 'daftar-sandi');
    return StudentSession(
      accessToken: _StudentApi._token,
      id: 'student-1',
      email: email,
      displayName: displayName,
    );
  }

  @override
  Future<StudentProfile> profile(String token) async {
    expect(token, _StudentApi._token);
    return const StudentProfile(
      id: 'student-1',
      email: 'rina@example.test',
      displayName: 'Rina Kampus',
    );
  }

  @override
  Future<StudentSession> updateProfile(
    String token, {
    String? displayName,
    String? email,
    String? currentPassword,
    String? newPassword,
  }) async {
    expect(token, _StudentApi._token);
    expect(displayName, 'Rina Baru');
    expect(email, 'rina-baru@example.test');
    expect(currentPassword, 'daftar-sandi');
    expect(newPassword, 'sandi-baru');
    updateCount++;
    return StudentSession(
      accessToken: 'new-session-token',
      id: 'student-1',
      email: email!,
      displayName: displayName,
    );
  }
}

class _MidtransStudentApi extends _StudentApi {
  static const snapUrl =
      'https://app.sandbox.midtrans.com/snap/v3/redirection/test';
  int startCount = 0;
  int statusCount = 0;
  int orderReads = 0;
  bool settled = false;
  bool passedDeadline = false;

  StudentOrder get _currentOrder => _makeOrder(
    settled
        ? 'PAID'
        : passedDeadline && statusCount > 0
        ? 'EXPIRED'
        : 'PENDING_PAYMENT',
    1,
    code: settled ? _StudentApi.pickupCode : null,
    gateway: 'midtrans',
    paymentUrl: startCount == 0 ? null : snapUrl,
    paymentExpiresAt: passedDeadline
        ? DateTime.now().subtract(const Duration(minutes: 1))
        : null,
    canOpenPayment: !passedDeadline,
  );

  @override
  Future<OrdersSnapshot> orders(String token) async {
    expectSync(token, _StudentApi._token);
    orderReads++;
    return OrdersSnapshot(orders: [_currentOrder], mockPaymentsEnabled: false);
  }

  @override
  Future<StudentOrder> startMidtrans(String token, String orderId) async {
    expect(token, _StudentApi._token);
    expect(orderId, _StudentApi._orderId);
    startCount++;
    return _currentOrder;
  }

  @override
  Future<StudentOrder> checkPayment(String token, String orderId) async {
    expect(token, _StudentApi._token);
    expect(orderId, _StudentApi._orderId);
    statusCount++;
    return _currentOrder;
  }
}
