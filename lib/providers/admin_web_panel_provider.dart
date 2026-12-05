import 'dart:async';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:mumtozashopadmin/view_model/category_view_model.dart';
import 'package:mumtozashopadmin/view_model/order_view_model.dart';
import 'package:mumtozashopadmin/view_model/product_view_model.dart';
import 'package:mumtozashopadmin/view_model/telegram_draft_view_model.dart';
import 'package:flutter/cupertino.dart';

class AdminWebPanelProvider extends ChangeNotifier {
  List<QueryDocumentSnapshot> categoriesList = [];
  StreamSubscription<QuerySnapshot>? categoryStreamSubscription;
  CategoryViewModel categoryViewModel = CategoryViewModel();

  List<QueryDocumentSnapshot> productsList = [];
  StreamSubscription<QuerySnapshot>? productsStreamSubscription;
  ProductViewModel productViewModel = ProductViewModel();

  List<QueryDocumentSnapshot> ordersList = [];
  StreamSubscription<QuerySnapshot>? ordersStreamSubscription;
  OrderViewModel orderViewModel = OrderViewModel();

  List<QueryDocumentSnapshot> telegramDraftsList = [];
  StreamSubscription<QuerySnapshot>? telegramDraftsStreamSubscription;
  TelegramDraftViewModel telegramDraftViewModel = TelegramDraftViewModel();

  int totalCategoriesNum = 0;
  int totalProductsNum = 0;
  int totalOrdersNum = 0;
  int ordersDeliveredNum = 0;
  int ordersCancelledNum = 0;
  int ordersOnTheWayNum = 0;
  int orderPendingProcessNum = 0;

  bool _isListening = false;

  /// Firestore oqimlarini boshlaydi. Faqat admin login qilgandan keyin
  /// chaqiriladi (AdminGate), qayta chaqirilsa hech narsa qilmaydi.
  void startListening() {
    if (_isListening) return;
    _isListening = true;
    getCategories();
    getProducts();
    getOrders();
    getTelegramDrafts();
  }

  /// Logout paytida oqimlarni to'xtatib, ma'lumotlarni tozalaydi.
  void stopListening() {
    _isListening = false;
    categoryStreamSubscription?.cancel();
    productsStreamSubscription?.cancel();
    ordersStreamSubscription?.cancel();
    telegramDraftsStreamSubscription?.cancel();
    categoriesList = [];
    telegramDraftsList = [];
    productsList = [];
    ordersList = [];
    totalCategoriesNum = 0;
    totalProductsNum = 0;
    totalOrdersNum = 0;
    ordersDeliveredNum = 0;
    ordersCancelledNum = 0;
    ordersOnTheWayNum = 0;
    orderPendingProcessNum = 0;
    notifyListeners();
  }

  getOrders() {
    ordersStreamSubscription?.cancel();

    ordersStreamSubscription = orderViewModel.fetchOrders().listen((snapshot) {
      ordersList = snapshot.docs;
      totalOrdersNum = snapshot.docs.length;

      getOrderStatusNum();

      notifyListeners();
    });
  }

  getOrderStatusNum() {
    ordersOnTheWayNum = 0;
    orderPendingProcessNum = 0;
    ordersDeliveredNum = 0;
    ordersCancelledNum = 0;

    for (int i = 0; i < ordersList.length; i++) {
      if (ordersList[i]["status"] == "DELIVERED") {
        ordersDeliveredNum++;
      } else if (ordersList[i]["status"] == "CANCELLED") {
        ordersCancelledNum++;
      } else if (ordersList[i]["status"] == "ON_THE_WAY") {
        ordersOnTheWayNum++;
      } else {
        orderPendingProcessNum++;
      }
    }

    notifyListeners();
  }

  getProducts() {
    productsStreamSubscription?.cancel();
    productsStreamSubscription = productViewModel.fetchProducts().listen((
      snapshot,
    ) {
      productsList = snapshot.docs;
      totalProductsNum = snapshot.docs.length;
      notifyListeners();
    });
  }

  getCategories() {
    categoryStreamSubscription?.cancel();

    categoryStreamSubscription = categoryViewModel.fetchCategories().listen((
      snapshot,
    ) {
      categoriesList = snapshot.docs;
      totalCategoriesNum = snapshot.docs.length;
      notifyListeners();
    });
  }

  getTelegramDrafts() {
    telegramDraftsStreamSubscription?.cancel();
    telegramDraftsStreamSubscription = telegramDraftViewModel
        .fetchPendingDrafts()
        .listen((snapshot) {
          telegramDraftsList = snapshot.docs;
          notifyListeners();
        });
  }
}
