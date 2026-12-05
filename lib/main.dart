import 'package:mumtozashopadmin/providers/admin_web_panel_provider.dart';
import 'package:mumtozashopadmin/views/auth/admin_gate.dart';
import 'package:mumtozashopadmin/views/categories/categories_page.dart';
import 'package:mumtozashopadmin/views/coupons/coupons_page.dart';
import 'package:mumtozashopadmin/views/dashboard_page.dart';
import 'package:mumtozashopadmin/views/orders/order_details_page.dart';
import 'package:mumtozashopadmin/views/orders/orders_page.dart';
import 'package:mumtozashopadmin/views/products/products_page.dart';
import 'package:mumtozashopadmin/views/products/update_products_page.dart';
import 'package:mumtozashopadmin/views/promoBanner/update_promo_banner_page.dart';
import 'package:mumtozashopadmin/views/telegram/telegram_drafts_page.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'views/promoBanner/promos_banners_page.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await Firebase.initializeApp(
    options: const FirebaseOptions(
      apiKey: "AIzaSyAW2szTvG-TtcS1OeYf4hexZR-QPeX0WjI",
      authDomain: "mumtozashop-98fe7.firebaseapp.com",
      projectId: "mumtozashop-98fe7",
      storageBucket: "mumtozashop-98fe7.firebasestorage.app",
      messagingSenderId: "659157662092",
      appId: "1:659157662092:web:fac94aeec14396beaa3ea9",
      measurementId: "G-T1HT1DX5FQ",
    ),
  );

  runApp(const MyApp());
}

class MyApp extends StatelessWidget {
  const MyApp({super.key});

  @override
  Widget build(BuildContext context) {
    return ChangeNotifierProvider(
      create: (context) => AdminWebPanelProvider(),
      child: MaterialApp(
        title: 'Admin WEB Panel',
        debugShowCheckedModeBanner: false,
        theme: ThemeData(
          colorScheme: ColorScheme.fromSeed(seedColor: Color(0xFFFFF0F5)),
        ),
        routes: {
          "/": (context) => const AdminGate(child: DashboardPage()),
          "/promos_banners": (context) =>
              const AdminGate(child: PromosBannersPage()),
          "/update_promo_banner": (context) =>
              const AdminGate(child: UpdatePromoBannerPage()),
          "/category": (context) => const AdminGate(child: CategoriesPage()),
          "/products": (context) => const AdminGate(child: ProductsPage()),
          "/update_product": (context) =>
              const AdminGate(child: UpdateProductsPage()),
          "/coupons": (context) => const AdminGate(child: CouponsPage()),
          "/orders": (context) => const AdminGate(child: OrdersPage()),
          "/order_details": (context) =>
              const AdminGate(child: OrderDetailsPage()),
          "/telegram_drafts": (context) =>
              const AdminGate(child: TelegramDraftsPage()),
        },
      ),
    );
  }
}
