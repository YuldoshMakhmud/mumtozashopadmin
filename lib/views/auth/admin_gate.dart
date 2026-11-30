import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../providers/admin_web_panel_provider.dart';
import 'admin_login_page.dart';

/// Har bir sahifani o'raydi: faqat Firestore'dagi `admins/{uid}` hujjati bor
/// foydalanuvchiga panelni ko'rsatadi. Aks holda login sahifasi chiqadi.
class AdminGate extends StatelessWidget {
  final Widget child;

  const AdminGate({super.key, required this.child});

  static Future<bool> isAdmin(User user) async {
    try {
      final doc = await FirebaseFirestore.instance
          .collection("admins")
          .doc(user.uid)
          .get();
      return doc.exists;
    } catch (_) {
      return false;
    }
  }

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<User?>(
      stream: FirebaseAuth.instance.authStateChanges(),
      builder: (context, authSnapshot) {
        if (authSnapshot.connectionState == ConnectionState.waiting) {
          return const _Loading();
        }

        final user = authSnapshot.data;
        if (user == null) return const AdminLoginPage();

        return FutureBuilder<bool>(
          key: ValueKey(user.uid),
          future: isAdmin(user),
          builder: (context, adminSnapshot) {
            if (!adminSnapshot.hasData) return const _Loading();

            if (adminSnapshot.data != true) {
              return const _NotAdminPage();
            }

            // Ma'lumot oqimlarini admin tasdiqlangandan keyin boshlaymiz
            context.read<AdminWebPanelProvider>().startListening();
            return child;
          },
        );
      },
    );
  }
}

class _Loading extends StatelessWidget {
  const _Loading();

  @override
  Widget build(BuildContext context) {
    return const Scaffold(
      body: Center(child: CircularProgressIndicator(color: Color(0xFFDD5D79))),
    );
  }
}

class _NotAdminPage extends StatelessWidget {
  const _NotAdminPage();

  @override
  Widget build(BuildContext context) {
    final email = FirebaseAuth.instance.currentUser?.email ?? "";
    return Scaffold(
      body: Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(Icons.lock_outline, size: 56, color: Color(0xFFDD5D79)),
              const SizedBox(height: 16),
              const Text(
                "Access denied",
                style: TextStyle(fontSize: 22, fontWeight: FontWeight.w600),
              ),
              const SizedBox(height: 8),
              Text(
                "$email is not an admin account.",
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 24),
              ElevatedButton.icon(
                onPressed: () => FirebaseAuth.instance.signOut(),
                icon: const Icon(Icons.logout),
                label: const Text("Sign out"),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
