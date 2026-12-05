import 'dart:convert';

import 'package:mumtozashopadmin/models/product_model.dart';
import 'package:mumtozashopadmin/models/telegram_draft_model.dart';
import 'package:mumtozashopadmin/view_model/telegram_draft_view_model.dart';
import 'package:mumtozashopadmin/view_model/product_view_model.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:image/image.dart' as img;
import '../widgets/category_text_form_field.dart';
import '../widgets/text_form_field.dart';
import 'dart:typed_data';

class UpdateProductsPage extends StatefulWidget {
  const UpdateProductsPage({super.key});

  @override
  State<UpdateProductsPage> createState() => _UpdateProductsPageState();
}

class _UpdateProductsPageState extends State<UpdateProductsPage> {
  final nameTextEditingController = TextEditingController();
  final oldPriceTextEditingController = TextEditingController();
  final newPriceTextEditingController = TextEditingController();
  final quantityTextEditingController = TextEditingController();
  final categoryTextEditingController = TextEditingController();
  final descTextEditingController = TextEditingController();
  final imageController = TextEditingController();
  late String productId = "";
  // Telegram qoralamasidan ochilgan bo'lsa, uning ID si
  String draftId = "";
  bool isSaving = false;
  final formGlobalKey = GlobalKey<FormState>();
  Uint8List? selectedImageBytes;
  ProductViewModel productViewModel = ProductViewModel();

  Future<void> submitForm() async {
    if (isSaving || !formGlobalKey.currentState!.validate()) return;

    final oldPrice = int.tryParse(
      oldPriceTextEditingController.text.replaceAll(RegExp(r"[\s.,]"), ""),
    );
    final newPrice = int.tryParse(
      newPriceTextEditingController.text.replaceAll(RegExp(r"[\s.,]"), ""),
    );
    final quantity = int.tryParse(quantityTextEditingController.text.trim());
    if (oldPrice == null || newPrice == null || quantity == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text("Narx va son faqat raqam bo'lishi kerak"),
          backgroundColor: Colors.red,
        ),
      );
      return;
    }

    final productDataMap = {
      "name": nameTextEditingController.text,
      "old_price": oldPrice,
      "new_price": newPrice,
      "quantity": quantity,
      "category": categoryTextEditingController.text,
      "desc": descTextEditingController.text,
      "image": imageController.text,
    };

    setState(() => isSaving = true);
    try {
      if (productId.isNotEmpty) {
        await productViewModel.updateProduct(
          docId: productId,
          dataMap: productDataMap,
        );
      } else {
        final ref = await productViewModel.addNewProduct(
          dataMap: productDataMap,
        );
        if (draftId.isNotEmpty) {
          await TelegramDraftViewModel().markApproved(
            draftId: draftId,
            productId: ref.id,
          );
        }
      }
    } catch (e) {
      if (!mounted) return;
      setState(() => isSaving = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text("Saqlab bo'lmadi: $e"),
          backgroundColor: Colors.red,
        ),
      );
      return;
    }

    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          productId.isNotEmpty ? "Product Updated" : "New Product Added",
        ),
        backgroundColor: Colors.green,
      ),
    );
    Navigator.pop(context);
  }

  pickImageAndCompress() async {
    final result = await FilePicker.platform.pickFiles(type: FileType.image);

    if (result != null && result.files.single.bytes != null) {
      final fileBytes = result.files.single.bytes!;
      final originalImage = img.decodeImage(fileBytes);

      if (originalImage != null) {
        final compressed = img.encodeJpg(originalImage, quality: 70);
        final base64Image = base64Encode(compressed);

        setState(() {
          imageController.text = base64Image;
          selectedImageBytes = Uint8List.fromList(compressed);

          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text("Image compressed and set"),
              backgroundColor: Colors.green,
            ),
          );
        });
      }
    }
  }

  displayDataOnTextFormField(ProductModel data) {
    productId = data.idProduct;
    nameTextEditingController.text = data.nameProduct;
    oldPriceTextEditingController.text = data.old_price_Product.toString();
    newPriceTextEditingController.text = data.new_price_Product.toString();
    quantityTextEditingController.text = data.maxQuantityProduct.toString();
    categoryTextEditingController.text = data.categoryProduct;
    descTextEditingController.text = data.descriptionProduct;
    imageController.text = data.imageProduct;

    try {
      selectedImageBytes = base64Decode(data.imageProduct);
    } catch (_) {
      selectedImageBytes = null;
    }

    setState(() {});
  }

  void displayDraftOnTextFormField(TelegramDraftModel draft) {
    draftId = draft.id;
    nameTextEditingController.text = draft.name;
    newPriceTextEditingController.text = draft.newPrice?.toString() ?? "";
    oldPriceTextEditingController.text =
        (draft.oldPrice ?? draft.newPrice)?.toString() ?? "";
    descTextEditingController.text = draft.desc;
    imageController.text = draft.image;
    try {
      selectedImageBytes = draft.image.isEmpty
          ? null
          : base64Decode(draft.image);
    } catch (_) {
      selectedImageBytes = null;
    }
    setState(() {});
  }

  @override
  void initState() {
    // TODO: implement initState
    super.initState();

    WidgetsBinding.instance.addPostFrameCallback((_) {
      final args = ModalRoute.of(context)?.settings.arguments;
      if (args != null && args is ProductModel) {
        displayDataOnTextFormField(args);
      } else if (args is TelegramDraftModel) {
        displayDraftOnTextFormField(args);
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        backgroundColor: Colors.green,
        foregroundColor: Colors.white,
        elevation: 4,
        shadowColor: Colors.deepPurple.shade200,
        titleSpacing: 20,
        title: Text(
          productId.isNotEmpty
              ? "Update Product"
              : draftId.isNotEmpty
              ? "Telegram'dan mahsulot qo'shish"
              : "Add New Product",
        ),
        centerTitle: true,
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16.0),
        child: Center(
          child: Column(
            children: [
              if (draftId.isNotEmpty)
                Container(
                  constraints: const BoxConstraints(maxWidth: 900),
                  margin: const EdgeInsets.only(bottom: 16),
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: Colors.orange.shade50,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: const Row(
                    children: [
                      Icon(Icons.info_outline, color: Colors.orange),
                      SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          "Ma'lumotlar Telegram postidan olindi. Kategoriya va sonini tanlang, qolganini tekshirib saqlang.",
                        ),
                      ),
                    ],
                  ),
                ),
              Center(
                child: ConstrainedBox(
                  constraints: BoxConstraints(
                    maxWidth: MediaQuery.of(context).size.width * 0.7,
                    minWidth: 300, // fallback for small screens
                  ),
                  child: Form(
                    key: formGlobalKey,
                    child: Column(
                      children: [
                        buildTextFormField(
                          controller: nameTextEditingController,
                          label: "Product Name",
                          validatorMsg: "This field cannot be empty.",
                        ),

                        SizedBox(height: 10),

                        buildTextFormField(
                          controller: oldPriceTextEditingController,
                          label: "Original Price",
                          validatorMsg: "This field cannot be empty.",
                        ),

                        SizedBox(height: 10),

                        buildTextFormField(
                          controller: newPriceTextEditingController,
                          label: "Sell Price",
                          validatorMsg: "This field cannot be empty.",
                        ),

                        SizedBox(height: 10),

                        buildTextFormField(
                          controller: quantityTextEditingController,
                          label: "Quantity Left",
                          validatorMsg: "This field cannot be empty.",
                        ),

                        SizedBox(height: 10),

                        buildCategoryTextFormField(
                          context,
                          categoryTextEditingController,
                        ),

                        SizedBox(height: 10),

                        buildTextFormField(
                          controller: descTextEditingController,
                          label: "Description",
                          validatorMsg: "This field cannot be empty.",
                          maxLines: 6,
                        ),

                        SizedBox(height: 10),

                        selectedImageBytes != null
                            ? Container(
                                margin: const EdgeInsets.symmetric(
                                  vertical: 12,
                                ),
                                height: 200,
                                width: double.infinity,
                                decoration: BoxDecoration(
                                  color: Colors.deepPurple.shade50,
                                  borderRadius: BorderRadius.circular(12),
                                ),
                                child: Image.memory(
                                  selectedImageBytes!,
                                  fit: BoxFit.fitHeight,
                                ),
                              )
                            : Container(),

                        SizedBox(height: 6),

                        ElevatedButton.icon(
                          onPressed: pickImageAndCompress,
                          icon: const Icon(Icons.image),
                          label: const Text("Pick & Compress Image"),
                          style: ElevatedButton.styleFrom(
                            backgroundColor: Colors.green,
                            foregroundColor: Colors.white,
                          ),
                        ),

                        SizedBox(height: 10),

                        buildTextFormField(
                          controller: imageController,
                          label: "Base64 Image",
                          validatorMsg: "Please Select an Image first.",
                          maxLines: 4,
                        ),

                        SizedBox(height: 20),

                        SizedBox(
                          width: double.infinity,
                          height: 50,
                          child: ElevatedButton(
                            onPressed: isSaving ? null : submitForm,
                            style: ElevatedButton.styleFrom(
                              backgroundColor: Colors.green,
                              foregroundColor: Colors.white,
                              textStyle: const TextStyle(fontSize: 18),
                            ),
                            child: Text(
                              productId.isNotEmpty
                                  ? "Update Product"
                                  : "Add New Product",
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
