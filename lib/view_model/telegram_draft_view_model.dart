import 'package:cloud_firestore/cloud_firestore.dart';

class TelegramDraftViewModel {
  CollectionReference get _drafts =>
      FirebaseFirestore.instance.collection("pending_products");

  /// Ko'rib chiqilishi kerak bo'lgan qoralamalar
  Stream<QuerySnapshot> fetchPendingDrafts() {
    return _drafts.where("status", isEqualTo: "pending").snapshots();
  }

  /// Mahsulot yaratildi — qoralamani u bilan bog'laymiz. Shundan keyin
  /// kanalda narx o'zgartirilsa, bot do'kondagi narxni ham yangilaydi.
  Future<void> markApproved({
    required String draftId,
    required String productId,
  }) {
    return _drafts.doc(draftId).update({
      "status": "approved",
      "product_id": productId,
      "reviewed_at": FieldValue.serverTimestamp(),
    });
  }

  /// O'chirish o'rniga "rejected" qilamiz: post keyin tahrirlansa ham qayta chiqmaydi
  Future<void> reject({required String draftId}) {
    return _drafts.doc(draftId).update({
      "status": "rejected",
      "reviewed_at": FieldValue.serverTimestamp(),
    });
  }
}
