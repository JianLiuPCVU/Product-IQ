export const retailEndpoints = {
  "Walmart APIs/Table.txt": {
    "path": "/commerce-walmart-ventures-api/dataCenter/defaultTable",
    "body": {
      "dataSet": "OmniMetrics",
      "dateDimension": "Daily",
      "aggregations": [
        "productId"
      ],
      "groupBys": [],
      "filters": {
        "productId": [],
        "customBrandName": [],
        "customCategory": [],
        "brandName": [],
        "category": [],
        "promotionStatus": [],
        "currentBadges": [],
        "labels": [],
        "historyLabels": []
      },
      "columnGroupTypes": [
        "Advertising",
        "OverallSales",
        "StoreSales"
      ],
      "isShowCompare": true,
      "isCompareCustom": false,
      "compareType": "YoY",
      "pageNum": 1,
      "pageSize": 10,
      "orderBys": [
        {
          "orderBy": "date",
          "orderType": "ascending"
        }
      ],
      "uniqueTimeZone": 8
    }
  },
  "Target APIs/Catalog.txt": {
    "path": "/commerce-target/catalog/page",
    "body": {
      "vendorNames": [],
      "targetClass": [],
      "targetBrand": [],
      "itemState": [],
      "gender": [],
      "importDesignation": [],
      "returnMethod": [],
      "merchandiseCategory": [],
      "targetProductSearchValue": [],
      "targetProductSearchType": "TCIN",
      "targetTagIds": [],
      "targetTagCondition": 0,
      "tcinStatus": [
        1
      ],
      "customBrand": [],
      "customCategory": [],
      "orderBy": "",
      "orderType": "",
      "pageSize": 10,
      "pageNum": 1,
      "uniqueTimeZone": 8
    }
  },
  "Target APIs/Sales.txt": {
    "path": "/commerce-target/sale/getPerformanceChart",
    "body": {
      "dimension": "Daily",
      "vendorNames": [],
      "targetClass": [],
      "targetBrand": [],
      "targetProductSearchType": "TCIN",
      "targetProductSearchValue": [],
      "fulfillmentType": [],
      "reportingChannel": [],
      "salesChannel": [],
      "locationIds": [],
      "targetTagIds": [],
      "targetTagCondition": 0,
      "productGroupBy": "TCIN",
      "isShowCompare": false,
      "customCategory": [],
      "customBrand": [],
      "channel": [],
      "isLocationTcinView": false,
      "isTcinChannelView": false,
      "pageNum": 1,
      "pageSize": 10,
      "orderBy": "",
      "orderType": "",
      "byProduct": true,
      "uniqueTimeZone": 8
    }
  },
  "Target APIs/Inventory.txt": {
    "path": "/commerce-target/inventory/inventoryProductChart",
    "body": {
      "targetBrand": [],
      "locationIds": [],
      "dimension": "Period",
      "targetTagIds": [],
      "targetTagCondition": 0,
      "productSearchType": "TCIN",
      "productSearchKeys": [],
      "vendorNames": [],
      "targetClass": [],
      "historical": false,
      "locationTcinView": false,
      "tabPosition": "D",
      "uniqueTimeZone": 8
    }
  }
};
