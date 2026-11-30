export const endpoints = {
  "Realtime Sales": {
    "path": "/sales/realTimeSalesPerformance",
    "body": {
      "markets": [],
      "onlyCompareSummaryData": false,
      "groupBy": "ASIN Market",
      "dimension": "Daily",
      "isCompareCustom": true,
      "vendorGroupIds": [],
      "customBrand": [],
      "customCategory": [],
      "filterAsinStatus": [
        "1"
      ],
      "amazonBrand": [],
      "amazonCategory": [],
      "searchKeys": [],
      "orderedRevenueRange": {
        "notIn": false
      },
      "orderedUnitsRange": {
        "notIn": false
      },
      "releaseDateRange": {},
      "salesRankOrderByType": "descending",
      "salesRankRange": {},
      "salesRankOrderBy": "orderedRevenue",
      "promotionEventFilter": {
        "conditionType": "OR",
        "inPromotion": false,
        "inCoupon": false
      },
      "vendorCodes": [],
      "tagIds": [],
      "tagCondition": 0,
      "searchType": "3",
      "searchKeyCondition": "0",
      "productValue": {
        "searchKeys": [],
        "searchType": "3",
        "searchKeyCondition": "0"
      },
      "productAvailability": [],
      "dateFilterMode": "Last 14 Days",
      "queryDailySalesData": false,
      "nonType": null,
      "zoneId": null,
      "tabPosition": "H",
      "hourlyType": "Trend",
      "valueFields": [
        "orderedRevenue",
        "orderedUnits",
        "avgSalePrice",
        "glanceViews",
        "cvr",
        "cogs"
      ],
      "type": "5",
      "uniqueTimeZone": 8,
      "commerceToMarket": null
    }
  },
  "Price Tracker": {
    "path": "/bugBoxTracking/getBugBoxRate",
    "body": {
      "fromPageTab": "5",
      "sellerIds": [],
      "sellerId": [],
      "uniqueTimeZone": 8,
      "commerceToMarket": null
    }
  },
  "History Inventory": {
    "path": "/Inventory/getInventoryForecastPageChart",
    "body": {
      "amazonBrand": [],
      "amazonCategory": [],
      "customCategory": [],
      "customBrand": [],
      "tagIds": [],
      "tagCondition": 0,
      "replenishmentCategories": [],
      "forecastType": "1",
      "vendorGroupIds": [],
      "market": [],
      "searchKeys": [],
      "distributorView": "MANUFACTURING",
      "sellingProgram": "RETAIL",
      "dimension": "Daily",
      "vendorCodes": [],
      "filterAsinStatus": [
        "1"
      ],
      "productAvailability": [],
      "productValue": {
        "searchKeys": [],
        "searchType": "3",
        "searchKeyCondition": "0"
      },
      "sort": "descending",
      "sortField": "Weeks of Cover",
      "uniqueTimeZone": 8,
      "nonType": null,
      "searchType": "3",
      "searchKeyCondition": "0",
      "needSales": false,
      "needPurchase": true,
      "commerceToMarket": null
    }
  },
  "History Sales": {
    "path": "/sales/productSalesPerformance",
    "body": {
      "isShowCompare": false,
      "markets": [],
      "distributorView": "Manufacturing",
      "sellingProgram": "Retail",
      "onlyCompareSummaryData": false,
      "groupBy": "ASIN Market",
      "dimension": "Period",
      "isCompareCustom": true,
      "vendorGroupIds": [],
      "customBrand": [],
      "customCategory": [],
      "filterAsinStatus": [],
      "amazonBrand": [],
      "amazonCategory": [],
      "searchKeys": [],
      "releaseDateRange": {},
      "orderedRevenueRange": {
        "notIn": false
      },
      "shippedRevenueRange": {
        "notIn": false
      },
      "orderedUnitsRange": {
        "notIn": false
      },
      "shippedUnitsRange": {
        "notIn": false
      },
      "adSpendRange": {
        "notIn": false
      },
      "adSalesRange": {
        "notIn": false
      },
      "adSaleUnitsRange": {
        "notIn": false
      },
      "salesRankOrderByType": "descending",
      "salesRankRange": {},
      "salesRankOrderBy": "orderedRevenue",
      "trafficRankRange": {},
      "trafficRankOrderBy": "glanceViews",
      "promotionEventFilter": {
        "conditionType": "OR",
        "inPromotion": false,
        "inCoupon": false
      },
      "brandCategorySplitLevel": 0,
      "tagIds": [],
      "tagCondition": 0,
      "searchType": "3",
      "searchKeyCondition": "0",
      "vendorCodes": [],
      "productValue": {
        "searchKeys": [],
        "searchType": "3",
        "searchKeyCondition": "0"
      },
      "productAvailability": [],
      "dateFilterMode": "Last 14 Days",
      "nonType": null,
      "tabPosition": "D",
      "type": "5",
      "valueFields": [
        "orderedRevenue",
        "orderedUnits",
        "shippedRevenue",
        "shippedUnits",
        "avgSalePrice",
        "glanceViews",
        "conversionRate",
        "adSales",
        "adSpend",
        "adClicks",
        "buyboxOwnership",
        "netPpm"
      ],
      "customMetricIds": [],
      "uniqueTimeZone": 8,
      "commerceToMarket": null
    }
  },
  "Realtime Inventory": {
    "path": "/Inventory/getHighlyAvailableInventoryPageChart",
    "body": {
      "market": [],
      "customCategory": [],
      "customBrand": [],
      "searchKeys": [],
      "tagIds": [],
      "tagCondition": 0,
      "vendorCodes": [],
      "filterAsinStatus": [
        "1"
      ],
      "productAvailability": [],
      "vendorGroupIds": [],
      "productValue": {
        "searchKeys": [],
        "searchType": "3",
        "searchKeyCondition": "0"
      },
      "amazonBrand": [],
      "amazonCategory": [],
      "repSuggestionType": "4",
      "nonType": null,
      "searchType": "3",
      "searchKeyCondition": "0",
      "uniqueTimeZone": 8,
      "commerceToMarket": null
    }
  }
};
