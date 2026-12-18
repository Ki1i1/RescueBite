import 'dart:async';
import 'dart:convert';
import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'api.dart';
import 'favorites_store.dart';
import 'midtrans_browser.dart';
import 'session_store.dart';

const _brand = Color(0xFF244D38);
const _lime = Color(0xFFD9ECA0);
const _background = Color(0xFFF7F8F3);
const _text = Color(0xFF203D30);

void main() => runApp(const RescueBiteApp());

class RescueBiteApp extends StatefulWidget {
  const RescueBiteApp({super.key, this.api});

  final RescueBiteApi? api;

  @override
  State<RescueBiteApp> createState() => _RescueBiteAppState();
}

class _RescueBiteAppState extends State<RescueBiteApp> {
  late final _api = widget.api ?? RescueBiteApi();

  @override
  void dispose() {
    if (widget.api == null) _api.close();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final colors = ColorScheme.fromSeed(seedColor: _brand).copyWith(
      primary: _brand,
      onPrimary: Colors.white,
      primaryContainer: _lime,
      onPrimaryContainer: _text,
      surface: _background,
      onSurface: _text,
    );
    return MaterialApp(
      title: 'RescueBite',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        useMaterial3: true,
        colorScheme: colors,
        scaffoldBackgroundColor: _background,
        inputDecorationTheme: InputDecorationTheme(
          filled: true,
          fillColor: Colors.white,
          border: OutlineInputBorder(borderRadius: BorderRadius.circular(16)),
        ),
        cardTheme: CardThemeData(
          color: Colors.white,
          elevation: 0,
          margin: EdgeInsets.zero,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(20),
            side: BorderSide(color: colors.outlineVariant),
          ),
        ),
      ),
      home: _StudentHome(api: _api),
    );
  }
}

class _StudentHome extends StatefulWidget {
  const _StudentHome({required this.api});

  final RescueBiteApi api;

  @override
  State<_StudentHome> createState() => _StudentHomeState();
}

class _StudentHomeState extends State<_StudentHome> {
  int _tab = 0;
  StudentSession? _session;
  List<Offer>? _offers;
  OrdersSnapshot? _orderSnapshot;
  String? _offerError;
  String? _orderError;
  bool _loadingOffers = false;
  bool _loadingOrders = false;
  bool _loggingOut = false;
  bool _editingProfile = false;
  String? _workingOrder;
  Timer? _paymentRefresh;
  bool _foreground = true;
  late final AppLifecycleListener _paymentLifecycle;
  String _search = '';
  bool _favoritesOnly = false;
  final _favorites = <String>{};
  final _favoritesStore = const FavoritesStore();
  final _sessionStore = const SessionStore();
  bool _favoritesReady = false;
  final _checkoutAttempts = <String, _CheckoutAttempt>{};

  @override
  void initState() {
    super.initState();
    _paymentLifecycle = AppLifecycleListener(
      onResume: _resumePayments,
      onHide: _pausePayments,
      onPause: _pausePayments,
    );
    unawaited(_loadOffers());
    unawaited(_loadFavorites());
    unawaited(_restoreSession());
  }

  @override
  void dispose() {
    _paymentRefresh?.cancel();
    _paymentLifecycle.dispose();
    super.dispose();
  }

  Future<List<Offer>?> _loadOffers() async {
    if (_loadingOffers) return null;
    setState(() {
      _loadingOffers = true;
      _offerError = null;
    });
    try {
      final offers = await widget.api.offers();
      if (mounted) setState(() => _offers = offers);
      return offers;
    } catch (error) {
      if (mounted) setState(() => _offerError = _errorText(error));
      return null;
    } finally {
      if (mounted) setState(() => _loadingOffers = false);
    }
  }

  Future<OrdersSnapshot?> _loadOrders({bool quiet = false}) async {
    final current = _session;
    if (current == null || _loadingOrders || _editingProfile) return null;
    setState(() {
      _loadingOrders = true;
      if (!quiet) _orderError = null;
    });
    try {
      final result = await widget.api.orders(current.accessToken);
      if (!mounted || _session != current) return null;
      setState(() {
        _orderSnapshot = result;
        _orderError = null;
      });
      return result;
    } catch (error) {
      if (!mounted || _session != current) return null;
      if (error is ApiException && error.unauthorized) {
        if (!_editingProfile) _expireSession();
      } else if (!quiet) {
        setState(() => _orderError = _errorText(error));
      }
      return null;
    } finally {
      if (mounted && _session == current) {
        setState(() => _loadingOrders = false);
        _schedulePaymentRefresh();
      }
    }
  }

  void _expireSession() {
    _clearSession();
    _notice('Sesi berakhir. Masuk kembali untuk melanjutkan.');
  }

  void _clearSession() {
    _paymentRefresh?.cancel();
    unawaited(_sessionStore.clear());
    setState(() {
      _session = null;
      _orderSnapshot = null;
      _orderError = null;
      _loadingOrders = false;
      _workingOrder = null;
    });
  }

  Future<void> _restoreSession() async {
    final saved = await _sessionStore.load();
    if (!mounted || _session != null || saved == null) return;
    setState(() => _session = saved);
    unawaited(_loadOrders(quiet: true));
  }

  void _notice(String text) {
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(text)));
  }

  void _selectTab(int index) {
    setState(() => _tab = index);
    if (index == 1 && _workingOrder == null) unawaited(_loadOrders());
  }

  Future<bool> _signIn({bool register = false}) async {
    if (_session != null) return true;
    final session = await Navigator.of(context).push<StudentSession>(
      MaterialPageRoute(
        builder: (_) => _LoginPage(api: widget.api, register: register),
      ),
    );
    if (!mounted || session == null) return false;
    setState(() => _session = session);
    unawaited(_sessionStore.save(session));
    if (_tab == 1) unawaited(_loadOrders());
    return true;
  }

  Future<void> _editProfile() async {
    final session = _session;
    if (_editingProfile ||
        _loggingOut ||
        _workingOrder != null ||
        session == null) {
      return;
    }
    _editingProfile = true;
    _paymentRefresh?.cancel();
    final updated = await Navigator.of(context).push<StudentSession>(
      MaterialPageRoute(
        builder: (_) => _ProfilePage(
          api: widget.api,
          session: session,
          onSessionExpired: () {
            if (mounted && _session == session) _expireSession();
          },
        ),
      ),
    );
    _editingProfile = false;
    if (!mounted || _session != session) return;
    if (updated != null) {
      setState(() {
        _session = updated;
        _loadingOrders = false;
      });
      unawaited(_sessionStore.save(updated));
      _notice('Profil berhasil disimpan.');
    }
    _schedulePaymentRefresh();
  }

  Future<void> _signOut() async {
    final session = _session;
    if (_loggingOut || session == null) return;
    setState(() => _loggingOut = true);
    try {
      await widget.api.logout(session.accessToken);
      if (mounted) _notice('Anda sudah keluar.');
    } catch (_) {
      if (mounted) _notice('Anda keluar dari aplikasi ini.');
    } finally {
      if (mounted) {
        _clearSession();
        setState(() => _loggingOut = false);
      }
    }
  }

  Future<void> _loadFavorites() async {
    final ids = await _favoritesStore.load();
    if (!mounted) return;
    setState(() {
      _favorites.addAll(ids);
      _favoritesReady = true;
    });
  }

  void _toggleFavorite(String offerId) {
    if (!_favoritesReady) return;
    setState(() {
      if (!_favorites.remove(offerId)) _favorites.add(offerId);
    });
    unawaited(_favoritesStore.save({..._favorites}));
  }

  String _checkoutKey(StudentSession session, Offer offer) =>
      '${session.id}:${offer.id}';

  Future<void> _openOffer(Offer offer) async {
    int? pendingQuantity() {
      final session = _session;
      if (session == null) return null;
      return _checkoutAttempts[_checkoutKey(session, offer)]?.quantity;
    }

    final submitted = await Navigator.of(context).push<bool>(
      MaterialPageRoute(
        builder: (_) => _OfferDetail(
          offer: offer,
          signedIn: _session != null,
          pendingQuantity: pendingQuantity,
          onSignIn: _signIn,
          onCheckout: (quantity) => _submitCheckout(offer, quantity),
        ),
      ),
    );
    if (!mounted || submitted != true) return;
    _selectTab(1);
    _notice('Pesanan tercatat. Cek statusnya di daftar Pesanan.');
    unawaited(_loadOffers());
  }

  Future<void> _buyAgain(StudentOrder order) async {
    if (_workingOrder != null || _loadingOffers) return;
    final session = _session;
    final offerId = order.offerId;
    if (session == null || offerId == null) return;
    setState(() => _workingOrder = order.id);
    final offers = await _loadOffers();
    if (!mounted || _session != session) return;
    setState(() => _workingOrder = null);
    if (offers == null) {
      _notice('Stok terbaru belum bisa diperiksa. Coba lagi.');
      return;
    }
    final cutoff = DateTime.now().add(
      order.isMidtrans ? const Duration(minutes: 5) : Duration.zero,
    );
    for (final offer in offers) {
      if (offer.id == offerId &&
          offer.availableStock > 0 &&
          offer.pickupEnd.isAfter(cutoff)) {
        await _openOffer(offer);
        return;
      }
    }
    _selectTab(0);
    _notice('Penawaran ini sudah habis atau waktu pemesanan telah berakhir.');
  }

  Future<OrderReceipt> _submitCheckout(Offer offer, int quantity) async {
    final session = _session;
    if (session == null) throw StateError('Student session required');
    final key = _checkoutKey(session, offer);
    final queued = _checkoutAttempts[key];
    final attempt = queued ?? _CheckoutAttempt(quantity, newRequestKey());
    _checkoutAttempts[key] = attempt;
    try {
      final receipt = await widget.api.checkout(
        session.accessToken,
        offer.id,
        attempt.quantity,
        attempt.requestKey,
      );
      _checkoutAttempts.remove(key);
      return receipt;
    } on ApiException catch (error) {
      if (error.unauthorized) {
        if (queued == null) _checkoutAttempts.remove(key);
        if (mounted && _session == session) _expireSession();
      } else if (!error.uncertain) {
        _checkoutAttempts.remove(key);
      }
      rethrow;
    }
  }

  bool get _hasPendingMidtrans =>
      _orderSnapshot?.orders.any(
        (order) =>
            order.isMidtrans &&
            order.status == 'PENDING_PAYMENT' &&
            (order.hasPaymentLink || order.paymentExpiresAt != null),
      ) ??
      false;

  void _pausePayments() {
    _foreground = false;
    _paymentRefresh?.cancel();
  }

  void _resumePayments() {
    _foreground = true;
    if (_hasPendingMidtrans && _workingOrder == null) {
      unawaited(_loadOrders(quiet: true));
    } else {
      _schedulePaymentRefresh();
    }
  }

  void _schedulePaymentRefresh() {
    _paymentRefresh?.cancel();
    if (!_foreground ||
        _session == null ||
        !_hasPendingMidtrans ||
        _editingProfile) {
      return;
    }
    _paymentRefresh = Timer(const Duration(seconds: 8), () {
      if (_workingOrder == null && !_loadingOrders) {
        unawaited(_loadOrders(quiet: true));
      } else {
        _schedulePaymentRefresh();
      }
    });
  }

  void _replaceOrder(StudentOrder updated) {
    final snapshot = _orderSnapshot;
    if (snapshot == null) return;
    setState(
      () => _orderSnapshot = OrdersSnapshot(
        orders: snapshot.orders
            .map((item) => item.id == updated.id ? updated : item)
            .toList(),
        mockPaymentsEnabled: snapshot.mockPaymentsEnabled,
      ),
    );
  }

  Future<void> _midtrans(
    StudentOrder order, {
    required bool openBrowser,
  }) async {
    final session = _session;
    if (session == null || _workingOrder != null || _loadingOrders) return;
    setState(() => _workingOrder = order.id);
    try {
      final updated = openBrowser
          ? await widget.api.startMidtrans(session.accessToken, order.id)
          : await widget.api.checkPayment(session.accessToken, order.id);
      if (!mounted || _session != session) return;
      _replaceOrder(updated);
      if (updated.status == 'PAID' || updated.status == 'COMPLETED') {
        _notice('Pembayaran Midtrans terverifikasi.');
      } else if (updated.status == 'EXPIRED') {
        _notice('Waktu pembayaran habis. Pesan lagi jika stok masih tersedia.');
        unawaited(_loadOffers());
      } else if (updated.status != 'PENDING_PAYMENT') {
        _notice('Pembayaran tidak dapat dilanjutkan. Lihat status pesanan.');
        unawaited(_loadOffers());
      } else if (!updated.canOpenMidtrans) {
        _notice('Waktu checkout habis. Periksa kembali status pembayaran.');
      } else if (openBrowser) {
        await openMidtransBrowser(updated.paymentUrl);
        if (mounted && _session == session) {
          _notice('Status pembayaran akan diperbarui otomatis di RescueBite.');
        }
      } else {
        _notice('Midtrans belum mengonfirmasi pembayaran.');
      }
    } on ApiException catch (error) {
      if (!mounted || _session != session) return;
      if (error.unauthorized) {
        _expireSession();
      } else {
        if (openBrowser && (error.uncertain || error.status == 409)) {
          await _loadOrders();
        }
        if (mounted && _session == session) _notice(error.message);
      }
    } catch (error) {
      if (mounted && _session == session) _notice(_errorText(error));
    } finally {
      if (mounted && _session == session) {
        setState(() => _workingOrder = null);
        _schedulePaymentRefresh();
      }
    }
  }

  Future<void> _changeOrder(StudentOrder order, {required bool pay}) async {
    if (_workingOrder != null || _loadingOrders) return;
    final session = _session;
    if (session == null) return;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(pay ? 'Bayar simulasi?' : 'Batalkan pesanan?'),
        content: Text(
          pay
              ? 'Simulasikan pembayaran ${_rupiah(order.totalPrice)}. Tidak ada uang yang ditagihkan.'
              : 'Stok akan dikembalikan ke penjual setelah pesanan dibatalkan.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Kembali'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: Text(pay ? 'Konfirmasi bayar' : 'Ya, batalkan'),
          ),
        ],
      ),
    );
    if (!mounted || confirmed != true || _session != session) return;
    setState(() => _workingOrder = order.id);
    final success = pay
        ? 'Pembayaran simulasi berhasil.'
        : 'Pesanan dibatalkan.';
    try {
      final updated = pay
          ? await widget.api.pay(session.accessToken, order.id)
          : await widget.api.cancel(session.accessToken, order.id);
      if (!mounted || _session != session) return;
      _replaceOrder(updated);
      _notice(success);
      if (!pay) unawaited(_loadOffers());
    } on ApiException catch (error) {
      if (!mounted || _session != session) return;
      if (error.unauthorized) {
        _expireSession();
      } else if (error.uncertain || error.status == 409) {
        final refreshed = await _loadOrders();
        if (!mounted || _session != session) return;
        final matching =
            refreshed?.orders.where((item) => item.id == order.id) ??
            const <StudentOrder>[];
        final state = matching.isEmpty ? null : matching.first.status;
        final confirmed = pay
            ? state == 'PAID' || state == 'COMPLETED'
            : state == 'CANCELLED';
        if (confirmed) {
          _notice(success);
          if (!pay) unawaited(_loadOffers());
        } else {
          _notice(
            state == 'PENDING_PAYMENT'
                ? 'Pesanan masih menunggu pembayaran.'
                : 'Periksa status terbaru di daftar pesanan.',
          );
        }
      } else {
        _notice(error.message);
      }
    } catch (error) {
      if (mounted && _session == session) _notice(_errorText(error));
    } finally {
      if (mounted && _session == session) setState(() => _workingOrder = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        titleSpacing: 16,
        title: const Row(
          children: [
            _BrandMark(),
            SizedBox(width: 10),
            Text('RescueBite', style: TextStyle(fontWeight: FontWeight.w800)),
          ],
        ),
      ),
      body: SafeArea(
        top: false,
        bottom: false,
        child: IndexedStack(
          index: _tab,
          children: [_catalog(), _orders(), _account()],
        ),
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _tab,
        onDestinationSelected: _selectTab,
        destinations: const [
          NavigationDestination(
            icon: Icon(Icons.storefront_outlined),
            selectedIcon: Icon(Icons.storefront),
            label: 'Jelajah',
          ),
          NavigationDestination(
            icon: Icon(Icons.receipt_long_outlined),
            selectedIcon: Icon(Icons.receipt_long),
            label: 'Pesanan',
          ),
          NavigationDestination(
            icon: Icon(Icons.person_outline),
            selectedIcon: Icon(Icons.person),
            label: 'Akun',
          ),
        ],
      ),
    );
  }

  Widget _catalog() {
    final query = _search.trim().toLowerCase();
    final visible = (_offers ?? const <Offer>[]).where((offer) {
      if (_favoritesOnly && !_favorites.contains(offer.id)) return false;
      return '${offer.name} ${offer.merchantName} ${offer.locationName}'
          .toLowerCase()
          .contains(query);
    });
    return RefreshIndicator(
      onRefresh: _loadOffers,
      child: _PageList(
        storageKey: const PageStorageKey('catalog'),
        children: [
          Container(
            padding: const EdgeInsets.all(22),
            decoration: BoxDecoration(
              color: _brand,
              borderRadius: BorderRadius.circular(24),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Makanan hemat\ndi kampus',
                  style: Theme.of(context).textTheme.headlineMedium?.copyWith(
                    color: _lime,
                    fontWeight: FontWeight.w800,
                    height: 1.12,
                  ),
                ),
                const SizedBox(height: 10),
                const Text(
                  'Pesan makanan surplus dan ambil langsung di kantin.',
                  style: TextStyle(color: Colors.white, height: 1.45),
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
          TextField(
            textInputAction: TextInputAction.search,
            onChanged: (value) => setState(() => _search = value),
            decoration: const InputDecoration(
              labelText: 'Cari makanan atau kantin',
              prefixIcon: Icon(Icons.search),
            ),
          ),
          const SizedBox(height: 8),
          Align(
            alignment: Alignment.centerLeft,
            child: FilterChip(
              avatar: const Icon(Icons.favorite_border),
              label: const Text('Favorit'),
              selected: _favoritesOnly,
              onSelected: (value) => setState(() => _favoritesOnly = value),
            ),
          ),
          const SizedBox(height: 8),
          if (_loadingOffers && _offers == null)
            const _Loading(label: 'Memuat penawaran')
          else if (_offerError != null)
            _Message(
              icon: Icons.cloud_off,
              title: 'Penawaran belum dapat dimuat',
              detail: _offerError,
              action: _loadOffers,
              actionLabel: 'Coba lagi',
            )
          else if (visible.isEmpty)
            _Message(
              icon: Icons.ramen_dining,
              title: _favoritesOnly
                  ? 'Belum ada favorit di daftar ini'
                  : query.isNotEmpty
                  ? 'Penawaran tidak ditemukan'
                  : 'Belum ada penawaran aktif',
              detail: _favoritesOnly
                  ? 'Ketuk ikon hati pada penawaran untuk menyimpannya.'
                  : query.isNotEmpty
                  ? 'Coba kata pencarian lain.'
                  : 'Tarik layar ke bawah untuk memeriksa penawaran terbaru.',
            )
          else
            ...visible.map(
              (offer) => Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: _OfferCard(
                  offer: offer,
                  favorite: _favorites.contains(offer.id),
                  onOpen: () => _openOffer(offer),
                  onFavorite: _favoritesReady
                      ? () => _toggleFavorite(offer.id)
                      : null,
                ),
              ),
            ),
        ],
      ),
    );
  }

  Widget _orders() {
    final orders = _orderSnapshot?.orders ?? const <StudentOrder>[];
    return RefreshIndicator(
      onRefresh: () async {
        if (_workingOrder == null) await _loadOrders();
      },
      child: _PageList(
        storageKey: const PageStorageKey('orders'),
        children: [
          Text(
            'Pesanan saya',
            style: Theme.of(context).textTheme.headlineSmall
                ?.copyWith(fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 14),
          if (_session == null)
            _Message(
              icon: Icons.lock_outline,
              title: 'Masuk untuk melihat pesanan',
              action: _signIn,
              actionLabel: 'Masuk',
            )
          else ...[
            if (_loadingOrders && _orderSnapshot == null)
              const _Loading(label: 'Memuat pesanan'),
            if (_orderError != null)
              _Message(
                icon: Icons.cloud_off,
                title: 'Status pesanan perlu diperbarui',
                detail: _orderError,
                action: _loadOrders,
                actionLabel: 'Perbarui',
              ),
            if (_orderSnapshot != null && orders.isEmpty && _orderError == null)
              _Message(
                icon: Icons.receipt_long_outlined,
                title: 'Belum ada pesanan',
                action: () => _selectTab(0),
                actionLabel: 'Lihat penawaran',
              ),
            ...orders.map(
              (order) => Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: _OrderCard(
                  order: order,
                  busy: _workingOrder == order.id,
                  available:
                      _orderError == null &&
                      !_loadingOrders &&
                      _workingOrder == null,
                  canPay:
                      ((order.isMidtrans && order.canOpenMidtrans) ||
                          (_orderSnapshot?.mockPaymentsEnabled == true &&
                              order.paymentGateway == 'mock')) &&
                      order.pickupEnd.isAfter(DateTime.now()),
                  onPay: () => order.isMidtrans
                      ? _midtrans(order, openBrowser: true)
                      : _changeOrder(order, pay: true),
                  onCheckStatus: () => _midtrans(order, openBrowser: false),
                  onCancel: () => _changeOrder(order, pay: false),
                  onBuyAgain: order.offerId == null
                      ? () => _selectTab(0)
                      : _loadingOffers
                      ? null
                      : () => _buyAgain(order),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _account() {
    final session = _session;
    return _PageList(
      storageKey: const PageStorageKey('account'),
      children: [
        Text(
          'Akun mahasiswa',
          style: Theme.of(context).textTheme.headlineSmall
              ?.copyWith(fontWeight: FontWeight.w800),
        ),
        const SizedBox(height: 14),
        if (session == null) ...[
          _Message(
            icon: Icons.person_outline,
            title: 'Masuk ke RescueBite',
            detail: 'Gunakan akun mahasiswa untuk memesan makanan.',
            action: _signIn,
            actionLabel: 'Masuk',
          ),
          const SizedBox(height: 12),
          OutlinedButton.icon(
            onPressed: () => _signIn(register: true),
            icon: const Icon(Icons.person_add_outlined),
            label: const Text('Buat akun mahasiswa'),
          ),
        ] else
          Card(
            child: Padding(
              padding: const EdgeInsets.all(18),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const CircleAvatar(
                      backgroundColor: _lime,
                      child: Icon(Icons.person_outline, color: _brand),
                    ),
                    title: Text(session.displayName ?? 'Mahasiswa'),
                  ),
                  Text(
                    session.email,
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  const SizedBox(height: 14),
                  FilledButton.icon(
                    onPressed: _loggingOut || _workingOrder != null
                        ? null
                        : _editProfile,
                    icon: const Icon(Icons.edit_outlined),
                    label: const Text('Ubah profil'),
                  ),
                  OutlinedButton.icon(
                    onPressed: _loggingOut ? null : _signOut,
                    icon: const Icon(Icons.logout),
                    label: Text(_loggingOut ? 'Keluar…' : 'Keluar'),
                  ),
                ],
              ),
            ),
          ),
      ],
    );
  }
}

class _CheckoutAttempt {
  const _CheckoutAttempt(this.quantity, this.requestKey);

  final int quantity;
  final String requestKey;
}

class _BrandMark extends StatelessWidget {
  const _BrandMark();

  @override
  Widget build(BuildContext context) => Container(
    width: 36,
    height: 36,
    decoration: BoxDecoration(
      color: _lime,
      borderRadius: BorderRadius.circular(12),
    ),
    child: const Icon(Icons.eco_outlined, color: _brand, size: 23),
  );
}

class _PageList extends StatelessWidget {
  const _PageList({required this.storageKey, required this.children});

  final PageStorageKey<String> storageKey;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Center(
    child: ConstrainedBox(
      constraints: const BoxConstraints(maxWidth: 680),
      child: ListView(
        key: storageKey,
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(16, 10, 16, 24),
        children: children,
      ),
    ),
  );
}

class _Loading extends StatelessWidget {
  const _Loading({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.all(28),
    child: Center(child: CircularProgressIndicator(semanticsLabel: label)),
  );
}

class _Message extends StatelessWidget {
  const _Message({
    required this.icon,
    required this.title,
    this.detail,
    this.action,
    this.actionLabel,
  });

  final IconData icon;
  final String title;
  final String? detail;
  final VoidCallback? action;
  final String? actionLabel;

  @override
  Widget build(BuildContext context) => Card(
    child: Padding(
      padding: const EdgeInsets.all(20),
      child: Column(
        children: [
          Icon(icon, color: _brand, size: 32),
          const SizedBox(height: 10),
          Text(
            title,
            textAlign: TextAlign.center,
            style: Theme.of(context).textTheme.titleMedium
                ?.copyWith(fontWeight: FontWeight.w700),
          ),
          if (detail != null) ...[
            const SizedBox(height: 6),
            Text(detail!, textAlign: TextAlign.center),
          ],
          if (action != null && actionLabel != null) ...[
            const SizedBox(height: 12),
            FilledButton(onPressed: action, child: Text(actionLabel!)),
          ],
        ],
      ),
    ),
  );
}

class _OfferPhoto extends StatelessWidget {
  const _OfferPhoto({required this.offer});

  final Offer offer;

  @override
  Widget build(BuildContext context) {
    const fallback = ColoredBox(
      color: Color(0xFFE6EEDC),
      child: Center(
        child: Icon(Icons.restaurant_menu, color: _brand, size: 32),
      ),
    );
    final url = Uri.tryParse(offer.photoUrl ?? '');
    if (url == null ||
        !url.hasAuthority ||
        (url.scheme != 'https' && url.scheme != 'http')) {
      return fallback;
    }
    return Image.network(
      url.toString(),
      fit: BoxFit.cover,
      width: double.infinity,
      height: double.infinity,
      excludeFromSemantics: true,
      errorBuilder: (_, _, _) => fallback,
    );
  }
}

class _OfferCard extends StatelessWidget {
  const _OfferCard({
    required this.offer,
    required this.favorite,
    required this.onOpen,
    required this.onFavorite,
  });

  final Offer offer;
  final bool favorite;
  final VoidCallback onOpen;
  final VoidCallback? onFavorite;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onOpen,
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(14),
                child: SizedBox(
                  width: 78,
                  height: 92,
                  child: _OfferPhoto(offer: offer),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      offer.name,
                      style: theme.textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    Text(
                      offer.merchantName,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: theme.textTheme.bodySmall,
                    ),
                    const SizedBox(height: 6),
                    Text(
                      _rupiah(offer.discountPrice),
                      style: theme.textTheme.titleMedium?.copyWith(
                        color: _brand,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    Text(
                      'Tersisa ${offer.availableStock} porsi',
                      style: theme.textTheme.bodySmall,
                    ),
                  ],
                ),
              ),
              IconButton(
                tooltip: favorite
                    ? 'Hapus ${offer.name} dari favorit'
                    : 'Simpan ${offer.name} ke favorit',
                onPressed: onFavorite,
                icon: Icon(
                  favorite ? Icons.favorite : Icons.favorite_border,
                  color: _brand,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _OfferDetail extends StatefulWidget {
  const _OfferDetail({
    required this.offer,
    required this.signedIn,
    required this.pendingQuantity,
    required this.onSignIn,
    required this.onCheckout,
  });

  final Offer offer;
  final bool signedIn;
  final int? Function() pendingQuantity;
  final Future<bool> Function() onSignIn;
  final Future<OrderReceipt> Function(int quantity) onCheckout;

  @override
  State<_OfferDetail> createState() => _OfferDetailState();
}

class _OfferDetailState extends State<_OfferDetail> {
  late int _quantity = widget.pendingQuantity() ?? 1;
  late bool _signedIn = widget.signedIn;
  late bool _retrying = widget.pendingQuantity() != null;
  bool _busy = false;
  String? _error;

  Future<void> _submit() async {
    if (_busy) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      if (!_signedIn) {
        final signedIn = await widget.onSignIn();
        if (mounted && signedIn) {
          final queued = widget.pendingQuantity();
          setState(() {
            _signedIn = true;
            _retrying = queued != null;
            if (queued != null) _quantity = queued;
          });
        }
        return;
      }
      final receipt = await widget.onCheckout(_quantity);
      if (receipt.status == 'EXPIRED') {
        if (!mounted) return;
        setState(() {
          _quantity = min(_quantity, max(1, widget.offer.availableStock));
          _retrying = false;
          _error = 'Pesanan sebelumnya kedaluwarsa. Buat pesanan baru untuk melanjutkan.';
        });
        return;
      }
      if (mounted) Navigator.pop(context, true);
    } catch (error) {
      if (!mounted) return;
      setState(() {
        if (error is ApiException && error.unauthorized) {
          _signedIn = false;
          _error = 'Sesi berakhir. Masuk kembali untuk melanjutkan.';
        } else {
          _retrying = error is! ApiException || error.uncertain;
          _error = _retrying
              ? 'Status pesanan belum diketahui. Ketuk Coba lagi untuk memakai permintaan yang sama, atau cek daftar Pesanan.'
              : _errorText(error);
        }
      });
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final offer = widget.offer;
    final limit = min(offer.availableStock, 5);
    final theme = Theme.of(context);
    final description = offer.description?.trim();
    return PopScope(
      canPop: !_busy,
      child: Scaffold(
        appBar: AppBar(title: const Text('Detail penawaran')),
        body: SafeArea(
          child: _PageList(
            storageKey: PageStorageKey('offer-${offer.id}'),
            children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(24),
                child: SizedBox(height: 176, child: _OfferPhoto(offer: offer)),
              ),
              const SizedBox(height: 16),
              Text(
                offer.name,
                style: theme.textTheme.headlineMedium?.copyWith(
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 4),
              Text(offer.merchantName, style: theme.textTheme.titleMedium),
              const SizedBox(height: 12),
              Wrap(
                crossAxisAlignment: WrapCrossAlignment.center,
                spacing: 10,
                runSpacing: 4,
                children: [
                  Text(
                    _rupiah(offer.discountPrice),
                    style: theme.textTheme.headlineSmall?.copyWith(
                      color: _brand,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  if (offer.normalPrice > offer.discountPrice)
                    Text(
                      _rupiah(offer.normalPrice),
                      style: const TextStyle(
                        decoration: TextDecoration.lineThrough,
                      ),
                    ),
                ],
              ),
              if (description != null && description.isNotEmpty) ...[
                const SizedBox(height: 12),
                Text(description),
              ],
              const SizedBox(height: 14),
              Card(
                child: Column(
                  children: [
                    ListTile(
                      leading: const Icon(Icons.place_outlined),
                      title: const Text('Lokasi pengambilan'),
                      subtitle: Text(offer.locationName),
                    ),
                    ListTile(
                      leading: const Icon(Icons.schedule),
                      title: const Text('Waktu pengambilan'),
                      subtitle: Text(
                        _pickup(offer.pickupStart, offer.pickupEnd),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              Wrap(
                alignment: WrapAlignment.spaceBetween,
                crossAxisAlignment: WrapCrossAlignment.center,
                spacing: 10,
                runSpacing: 6,
                children: [
                  Text(
                    'Jumlah porsi',
                    style: theme.textTheme.titleMedium?.copyWith(
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      IconButton(
                        tooltip: 'Kurangi porsi',
                        icon: const Icon(Icons.remove_circle_outline),
                        onPressed: _busy || _retrying || _quantity <= 1
                            ? null
                            : () => setState(() => _quantity--),
                      ),
                      Semantics(
                        liveRegion: true,
                        label: '$_quantity porsi',
                        child: ExcludeSemantics(child: Text('$_quantity')),
                      ),
                      IconButton(
                        tooltip: 'Tambah porsi',
                        icon: const Icon(Icons.add_circle_outline),
                        onPressed: _busy || _retrying || _quantity >= limit
                            ? null
                            : () => setState(() => _quantity++),
                      ),
                    ],
                  ),
                ],
              ),
              Text(
                'Total ${_rupiah(_quantity * offer.discountPrice)}',
                style: theme.textTheme.titleLarge?.copyWith(
                  fontWeight: FontWeight.w800,
                ),
              ),
              if (_error != null) ...[
                const SizedBox(height: 10),
                _InlineError(_error!),
              ],
              const SizedBox(height: 14),
              FilledButton.icon(
                onPressed: _busy || (limit == 0 && !_retrying) ? null : _submit,
                icon: const Icon(Icons.shopping_bag_outlined),
                label: Text(
                  _busy
                      ? 'Memproses…'
                      : !_signedIn
                      ? 'Masuk untuk pesan'
                      : _retrying
                      ? 'Coba lagi'
                      : 'Buat pesanan',
                ),
              ),
              const SizedBox(height: 8),
              const Text(
                'Pembayaran dilakukan setelah pesanan dibuat.',
                textAlign: TextAlign.center,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _OrderCard extends StatelessWidget {
  const _OrderCard({
    required this.order,
    required this.busy,
    required this.available,
    required this.canPay,
    required this.onPay,
    required this.onCheckStatus,
    required this.onCancel,
    required this.onBuyAgain,
  });

  final StudentOrder order;
  final bool busy;
  final bool available;
  final bool canPay;
  final VoidCallback onPay;
  final VoidCallback onCheckStatus;
  final VoidCallback onCancel;
  final VoidCallback? onBuyAgain;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final color = theme.colorScheme;
    final fulfilledPayment =
        order.status == 'PAID' || order.status == 'COMPLETED';
    final code = fulfilledPayment ? order.pickupCode : null;
    final status = switch (order.status) {
      'PENDING_PAYMENT' => 'Menunggu pembayaran',
      'PAID' => 'Siap diambil',
      'COMPLETED' => 'Sudah diambil',
      'CANCELLED' => 'Dibatalkan',
      'EXPIRED' => 'Kedaluwarsa',
      'FAILED' => 'Gagal',
      _ => 'Lihat status terbaru',
    };
    final pending = order.status == 'PENDING_PAYMENT';
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
              decoration: BoxDecoration(
                color: order.status == 'PAID' || order.status == 'COMPLETED'
                    ? _lime
                    : color.secondaryContainer,
                borderRadius: BorderRadius.circular(999),
              ),
              child: Text(
                status,
                style: theme.textTheme.labelMedium?.copyWith(
                  color: _text,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
            const SizedBox(height: 10),
            Text(
              order.productName,
              style: theme.textTheme.titleLarge?.copyWith(
                fontWeight: FontWeight.w800,
              ),
            ),
            Text(
              '${order.quantity} porsi · ${_rupiah(order.totalPrice)}',
              style: theme.textTheme.bodyMedium,
            ),
            const SizedBox(height: 8),
            Text('${order.merchantName} · ${order.locationName}'),
            Text(
              _pickup(order.pickupStart, order.pickupEnd),
              style: theme.textTheme.bodySmall,
            ),
            if (code != null && code.isNotEmpty) ...[
              const SizedBox(height: 12),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: _background,
                  borderRadius: BorderRadius.circular(14),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text('Kode pengambilan'),
                    Row(
                      children: [
                        Expanded(
                          child: SelectableText(
                            code,
                            style: theme.textTheme.titleLarge?.copyWith(
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        ),
                        IconButton(
                          tooltip: 'Salin kode pengambilan',
                          icon: const Icon(Icons.copy_outlined),
                          onPressed: () async {
                            await Clipboard.setData(ClipboardData(text: code));
                            if (!context.mounted) return;
                            ScaffoldMessenger.of(context).showSnackBar(
                              const SnackBar(content: Text('Kode disalin.')),
                            );
                          },
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
            if (pending) ...[
              const SizedBox(height: 12),
              if (busy)
                const LinearProgressIndicator(
                  semanticsLabel: 'Memproses pesanan',
                ),
              if (order.isMidtrans)
                Text(
                  order.canOpenMidtrans
                      ? 'Midtrans Sandbox · tanpa uang nyata'
                      : 'Waktu checkout habis. Cek status sebelum memesan lagi.',
                  style: theme.textTheme.bodySmall,
                ),
              Wrap(
                spacing: 8,
                runSpacing: 6,
                children: [
                  if (canPay)
                    FilledButton(
                      onPressed: available ? onPay : null,
                      child: Text(
                        order.isMidtrans
                            ? 'Bayar via Midtrans'
                            : 'Bayar simulasi',
                      ),
                    ),
                  if (order.isMidtrans)
                    OutlinedButton(
                      onPressed: available ? onCheckStatus : null,
                      child: const Text('Cek status pembayaran'),
                    ),
                  if (order.canCancelPending)
                    OutlinedButton(
                      onPressed: available ? onCancel : null,
                      child: const Text('Batalkan'),
                    ),
                ],
              ),
            ],
            if (order.status == 'EXPIRED') ...[
              const SizedBox(height: 12),
              FilledButton(
                onPressed: available ? onBuyAgain : null,
                child: Text(
                  order.offerId == null ? 'Lihat penawaran' : 'Beli lagi',
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _LoginPage extends StatefulWidget {
  const _LoginPage({required this.api, required this.register});

  final RescueBiteApi api;
  final bool register;

  @override
  State<_LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends State<_LoginPage> {
  final _form = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _password = TextEditingController();
  late bool _registering = widget.register;
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_busy || !(_form.currentState?.validate() ?? false)) return;
    FocusScope.of(context).unfocus();
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final session = _registering
          ? await widget.api.register(
              displayName: _name.text.trim(),
              email: _email.text.trim(),
              password: _password.text,
            )
          : await widget.api.login(_email.text.trim(), _password.text);
      if (mounted) Navigator.pop(context, session);
    } catch (error) {
      if (mounted) setState(() => _error = _errorText(error));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(_registering ? 'Daftar' : 'Masuk')),
    body: SafeArea(
      child: Form(
        key: _form,
        child: AutofillGroup(
          child: _PageList(
            storageKey: const PageStorageKey('sign-in'),
            children: [
              const Align(alignment: Alignment.centerLeft, child: _BrandMark()),
              const SizedBox(height: 12),
              Text(
                _registering
                    ? 'Buat akun mahasiswa'
                    : 'Masuk sebagai mahasiswa',
                style: Theme.of(context).textTheme.headlineMedium
                    ?.copyWith(fontWeight: FontWeight.w800),
              ),
              const SizedBox(height: 20),
              if (_registering) ...[
                TextFormField(
                  controller: _name,
                  enabled: !_busy,
                  autofillHints: const [AutofillHints.name],
                  textCapitalization: TextCapitalization.words,
                  textInputAction: TextInputAction.next,
                  decoration: const InputDecoration(
                    labelText: 'Nama tampilan',
                    prefixIcon: Icon(Icons.person_outline),
                  ),
                  validator: _validateDisplayName,
                ),
                const SizedBox(height: 12),
              ],
              TextFormField(
                controller: _email,
                enabled: !_busy,
                autofillHints: const [AutofillHints.username],
                keyboardType: TextInputType.emailAddress,
                textInputAction: TextInputAction.next,
                decoration: const InputDecoration(
                  labelText: 'Email',
                  prefixIcon: Icon(Icons.mail_outline),
                ),
                validator: _validateEmail,
              ),
              const SizedBox(height: 12),
              _PasswordField(
                key: ValueKey(_registering),
                controller: _password,
                label: 'Kata sandi',
                enabled: !_busy,
                autofillHint: _registering
                    ? AutofillHints.newPassword
                    : AutofillHints.password,
                onFieldSubmitted: (_) => _submit(),
                validator: _registering
                    ? _validateNewPassword
                    : (text) =>
                          (text ?? '').isEmpty ? 'Masukkan kata sandi.' : null,
              ),
              if (_error != null) ...[
                const SizedBox(height: 12),
                _InlineError(_error!),
              ],
              const SizedBox(height: 16),
              FilledButton(
                onPressed: _busy ? null : _submit,
                child: Text(
                  _busy
                      ? 'Memproses…'
                      : _registering
                      ? 'Daftar'
                      : 'Masuk',
                ),
              ),
              TextButton(
                onPressed: _busy
                    ? null
                    : () {
                        _password.clear();
                        setState(() {
                          _registering = !_registering;
                          _error = null;
                        });
                      },
                child: Text(
                  _registering
                      ? 'Sudah punya akun? Masuk'
                      : 'Belum punya akun? Daftar',
                ),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}

class _ProfilePage extends StatefulWidget {
  const _ProfilePage({
    required this.api,
    required this.session,
    required this.onSessionExpired,
  });

  final RescueBiteApi api;
  final StudentSession session;
  final VoidCallback onSessionExpired;

  @override
  State<_ProfilePage> createState() => _ProfilePageState();
}

class _ProfilePageState extends State<_ProfilePage> {
  final _form = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _currentPassword = TextEditingController();
  final _newPassword = TextEditingController();
  StudentProfile? _profile;
  bool _loading = true;
  bool _saving = false;
  String? _error;

  String get _updatedEmail => _email.text.trim().toLowerCase();
  bool get _emailChanged => _updatedEmail != _profile?.email.toLowerCase();
  bool get _needsPassword => _emailChanged || _newPassword.text.isNotEmpty;

  @override
  void initState() {
    super.initState();
    unawaited(_load());
  }

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _currentPassword.dispose();
    _newPassword.dispose();
    super.dispose();
  }

  void _fail(Object error) {
    if (error is ApiException && error.unauthorized) {
      Navigator.pop(context);
      widget.onSessionExpired();
    } else {
      setState(() => _error = _errorText(error));
    }
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final profile = await widget.api.profile(widget.session.accessToken);
      if (!mounted) return;
      _name.text = profile.displayName ?? '';
      _email.text = profile.email;
      setState(() => _profile = profile);
    } catch (error) {
      if (mounted) _fail(error);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _save() async {
    final profile = _profile;
    if (_saving ||
        profile == null ||
        !(_form.currentState?.validate() ?? false)) {
      return;
    }
    final name = _name.text.trim();
    final nameChanged = name != (profile.displayName ?? '');
    if (!nameChanged && !_needsPassword) return;
    FocusScope.of(context).unfocus();
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      final updated = await widget.api.updateProfile(
        widget.session.accessToken,
        displayName: nameChanged ? name : null,
        email: _emailChanged ? _updatedEmail : null,
        currentPassword: _needsPassword ? _currentPassword.text : null,
        newPassword: _newPassword.text.isEmpty ? null : _newPassword.text,
      );
      if (mounted) Navigator.pop(context, updated);
    } catch (error) {
      if (mounted) _fail(error);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) => PopScope(
    canPop: !_saving,
    child: Scaffold(
      appBar: AppBar(title: const Text('Ubah profil')),
      body: SafeArea(
        child: Form(
          key: _form,
          child: AutofillGroup(
            child: _PageList(
              storageKey: const PageStorageKey('student-profile'),
              children: [
                if (_loading)
                  const _Loading(label: 'Memuat profil')
                else if (_profile == null)
                  _Message(
                    icon: Icons.error_outline,
                    title: 'Profil belum dapat dimuat',
                    detail: _error,
                    action: _load,
                    actionLabel: 'Coba lagi',
                  )
                else ...[
                  TextFormField(
                    controller: _name,
                    enabled: !_saving,
                    autofillHints: const [AutofillHints.name],
                    textCapitalization: TextCapitalization.words,
                    textInputAction: TextInputAction.next,
                    decoration: const InputDecoration(
                      labelText: 'Nama tampilan',
                    ),
                    onChanged: (_) => setState(() {}),
                    validator: (text) =>
                        _profile?.displayName == null &&
                            (text ?? '').trim().isEmpty
                        ? null
                        : _validateDisplayName(text),
                  ),
                  const SizedBox(height: 12),
                  TextFormField(
                    controller: _email,
                    enabled: !_saving,
                    autofillHints: const [AutofillHints.username],
                    keyboardType: TextInputType.emailAddress,
                    textInputAction: TextInputAction.next,
                    decoration: const InputDecoration(labelText: 'Email'),
                    onChanged: (_) => setState(() {}),
                    validator: _validateEmail,
                  ),
                  const SizedBox(height: 12),
                  _PasswordField(
                    controller: _newPassword,
                    label: 'Kata sandi baru',
                    helperText: 'Opsional. Isi minimal 8 karakter jika ingin mengganti sandi.',
                    enabled: !_saving,
                    autofillHint: AutofillHints.newPassword,
                    onChanged: (_) => setState(() {}),
                    validator: (text) => (text ?? '').isEmpty
                        ? null
                        : _validateNewPassword(text),
                  ),
                  if (_needsPassword) ...[
                    const SizedBox(height: 12),
                    _PasswordField(
                      controller: _currentPassword,
                      label: 'Kata sandi saat ini',
                      helperText:
                          'Diperlukan untuk mengganti email atau kata sandi.',
                      enabled: !_saving,
                      autofillHint: AutofillHints.password,
                      onFieldSubmitted: (_) => _save(),
                      validator: (text) => (text ?? '').isEmpty
                          ? 'Masukkan kata sandi saat ini.'
                          : null,
                    ),
                  ],
                  if (_error != null) ...[
                    const SizedBox(height: 12),
                    _InlineError(_error!),
                  ],
                  const SizedBox(height: 16),
                  FilledButton(
                    onPressed:
                        _saving ||
                            (_name.text.trim() ==
                                    (_profile?.displayName ?? '') &&
                                !_needsPassword)
                        ? null
                        : _save,
                    child: Text(_saving ? 'Menyimpan…' : 'Simpan perubahan'),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    ),
  );
}

class _PasswordField extends StatefulWidget {
  const _PasswordField({
    super.key,
    required this.controller,
    required this.label,
    required this.enabled,
    required this.autofillHint,
    this.helperText,
    this.validator,
    this.onChanged,
    this.onFieldSubmitted,
  });

  final TextEditingController controller;
  final String label, autofillHint;
  final String? helperText;
  final bool enabled;
  final FormFieldValidator<String>? validator;
  final ValueChanged<String>? onChanged, onFieldSubmitted;

  @override
  State<_PasswordField> createState() => _PasswordFieldState();
}

class _PasswordFieldState extends State<_PasswordField> {
  bool _hidden = true;

  @override
  Widget build(BuildContext context) => TextFormField(
    controller: widget.controller,
    enabled: widget.enabled,
    obscureText: _hidden,
    autofillHints: [widget.autofillHint],
    enableSuggestions: false,
    autocorrect: false,
    onChanged: widget.onChanged,
    onFieldSubmitted: widget.onFieldSubmitted,
    validator: widget.validator,
    decoration: InputDecoration(
      labelText: widget.label,
      helperText: widget.helperText,
      helperMaxLines: 2,
      prefixIcon: const Icon(Icons.lock_outline),
      suffixIcon: IconButton(
        tooltip:
            '${_hidden ? 'Tampilkan' : 'Sembunyikan'} ${widget.label.toLowerCase()}',
        icon: Icon(
          _hidden ? Icons.visibility_outlined : Icons.visibility_off_outlined,
        ),
        onPressed: widget.enabled
            ? () => setState(() => _hidden = !_hidden)
            : null,
      ),
    ),
  );
}

String? _validateDisplayName(String? text) {
  final length = (text ?? '').trim().runes.length;
  return length < 2 || length > 80
      ? 'Nama tampilan harus 2–80 karakter.'
      : null;
}

String? _validateEmail(String? text) =>
    RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(text?.trim() ?? '')
    ? null
    : 'Masukkan email yang valid.';

String? _validateNewPassword(String? text) {
  final value = text ?? '';
  if (value.runes.length < 8) return 'Kata sandi minimal 8 karakter.';
  if (utf8.encode(value).length > 72) {
    return 'Kata sandi terlalu panjang. Gunakan hingga 72 byte.';
  }
  return null;
}

class _InlineError extends StatelessWidget {
  const _InlineError(this.text);

  final String text;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return Semantics(
      liveRegion: true,
      child: Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: colors.errorContainer,
          borderRadius: BorderRadius.circular(12),
        ),
        child: Text(text, style: TextStyle(color: colors.onErrorContainer)),
      ),
    );
  }
}

String _errorText(Object error) =>
    error is ApiException ? error.message : 'Terjadi gangguan. Coba lagi.';

String _rupiah(int amount) =>
    'Rp${amount.toString().replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (_) => '.')}';

String _pickup(DateTime start, DateTime end) {
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'Mei',
    'Jun',
    'Jul',
    'Agu',
    'Sep',
    'Okt',
    'Nov',
    'Des',
  ];
  final localStart = start.toUtc().add(const Duration(hours: 7));
  final localEnd = end.toUtc().add(const Duration(hours: 7));
  String day(DateTime time) => '${time.day} ${months[time.month - 1]}';
  String clock(DateTime time) =>
      '${time.hour.toString().padLeft(2, '0')}.${time.minute.toString().padLeft(2, '0')}';
  final endDay = day(localEnd) != day(localStart) ? '${day(localEnd)}, ' : '';
  return '${day(localStart)}, ${clock(localStart)}–$endDay${clock(localEnd)} WIB';
}
