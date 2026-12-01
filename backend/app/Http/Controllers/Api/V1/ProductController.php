<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\V1\ProductResource;
use App\Models\Category;
use App\Models\Product;
use App\Traits\ApiResponses;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ProductController extends Controller
{
    use ApiResponses;

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'search' => ['nullable', 'string', 'max:100'],
            'category_id' => ['nullable', 'integer', 'exists:categories,id'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:50'],
            'page' => ['nullable', 'integer', 'min:1'],
            'sort' => ['nullable', 'in:name,price,created_at'],
            'direction' => ['nullable', 'in:asc,desc'],
        ]);

        $query = Product::query()->with('category');

        if (! empty($filters['search'])) {
            $query->where(function ($builder) use ($filters): void {
                $builder->where('name', 'like', '%'.$filters['search'].'%')
                    ->orWhere('description', 'like', '%'.$filters['search'].'%');
            });
        }

        if (! empty($filters['category_id'])) {
            $query->where('category_id', $filters['category_id']);
        }

        $sort = $filters['sort'] ?? 'created_at';
        $direction = $filters['direction'] ?? 'desc';
        $products = $query->orderBy($sort, $direction)
            ->paginate($filters['per_page'] ?? 10)
            ->appends($request->query());
        $collection = ProductResource::collection($products)->response()->getData(true);

        return response()->json([
            'data' => $collection['data'],
            'message' => 'Products retrieved successfully',
            'status' => 200,
            'links' => $collection['links'],
            'meta' => $collection['meta'],
        ]);
    }

    public function show(Product $product): JsonResponse
    {
        $product->load('category');

        return $this->ok('Product retrieved successfully', new ProductResource($product));
    }

    public function dashboard(): JsonResponse
    {
        $categories = Category::query()
            ->withCount('products')
            ->withSum('products', 'price')
            ->orderBy('name')
            ->get(['id', 'name', 'description']);
        $recentProducts = Product::query()->with('category')->latest()->limit(5)->get();

        return $this->ok('Dashboard data retrieved successfully', [
            'stats' => [
                'total_products' => Product::count(),
                'total_categories' => Category::count(),
                'total_value' => Product::sum('price'),
                'average_price' => Product::avg('price'),
            ],
            'categories' => $categories,
            'recent_products' => ProductResource::collection($recentProducts)->resolve(),
        ]);
    }

    public function queries(): JsonResponse
    {
        // =========================================================
        // A. RETRIEVING DATA
        // =========================================================
        // Get the name and price of all products.
        $nameAndPrice = Product::select('name', 'price')->get();

        // Load products with their category (avoids N+1 queries).
        $productsWithCategory = Product::with('category')->get();

        // Get the product id and name, ordered by price ascending.
        $productsOrderedByPrice = Product::select('id', 'name', 'price')
            ->orderBy('price', 'asc')
            ->get();

        // Get the first 5 rows from the products table.
        $firstFiveProducts = Product::limit(5)->get();

        // =========================================================
        // B. FILTERING DATA
        // =========================================================
        // Get products with a price more than or equal to 3.
        $priceGreaterThanOrEqual = Product::where('price', '>=', 3)->get();

        // Get products in the 'Electronics' category.
        $electronics = Product::whereHas('category', function ($q) {
            $q->where('name', 'Electronics');
        })->get();

        // =========================================================
        // C. AGGREGATING DATA
        // =========================================================
        // Get the total price across all products.
        $totalPrice = Product::sum('price');

        // Get the average price per product.
        $averagePrice = round(Product::avg('price'), 2);

        // Get the product with the highest price.
        $highestPrice = Product::max('price');

        // Get the product with the lowest price.
        $lowestPrice = Product::min('price');

        // =========================================================
        // D. GROUPING, FILTERING, AND SORTING
        // =========================================================
        // Get the total price of products for each category.
        $totalPricePerCategory = Product::join('categories', 'products.category_id', '=', 'categories.id')
            ->select('categories.name', DB::raw('SUM(products.price) as total_price'))
            ->groupBy('categories.name')
            ->get();

        // Get the average price for each category.
        $averagePricePerCategory = Product::join('categories', 'products.category_id', '=', 'categories.id')
            ->select('categories.name', DB::raw('AVG(products.price) as avg_price'))
            ->groupBy('categories.name')
            ->get();

        // Get the product with the lowest price per category.
        $lowestPricePerCategory = Product::join('categories', 'products.category_id', '=', 'categories.id')
            ->select('categories.name', DB::raw('MIN(products.price) as min_price'))
            ->groupBy('categories.name')
            ->get();

        // Get the average price per category, sorted ascending.
        $averagePriceSorted = Product::join('categories', 'products.category_id', '=', 'categories.id')
            ->select('categories.name', DB::raw('AVG(products.price) as avg_price'))
            ->groupBy('categories.name')
            ->orderBy('avg_price', 'asc')
            ->get();

        // Get the average price for 'Electronics' and 'Books' categories.
        $electronicsAndBooks = Product::join('categories', 'products.category_id', '=', 'categories.id')
            ->whereIn('categories.name', ['Electronics', 'Books'])
            ->select('categories.name', DB::raw('AVG(products.price) as avg_price'))
            ->groupBy('categories.name')
            ->get();

        $queryResults = [
            'nameAndPrice' => $nameAndPrice,
            'productsWithCategory' => $productsWithCategory,
            'productsOrderedByPrice' => $productsOrderedByPrice,
            'firstFiveProducts' => $firstFiveProducts,
            'priceGreaterThanOrEqual' => $priceGreaterThanOrEqual,
            'electronics' => $electronics,
            'totalPrice' => $totalPrice,
            'averagePrice' => $averagePrice,
            'highestPrice' => $highestPrice,
            'lowestPrice' => $lowestPrice,
            'totalPricePerCategory' => $totalPricePerCategory,
            'averagePricePerCategory' => $averagePricePerCategory,
            'lowestPricePerCategory' => $lowestPricePerCategory,
            'averagePriceSorted' => $averagePriceSorted,
            'electronicsAndBooks' => $electronicsAndBooks,
        ];

        return response()->json([
            'message' => 'Query results retrieved successfully',
            'data' => $queryResults,
        ]);
    }
}
